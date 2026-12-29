import ExpoModulesCore
import HealthKit

/// A finished REMATCH session, as JavaScript hands it over. Times are epoch milliseconds.
struct WorkoutRecord: Record {
  @Field var start: Double = 0
  @Field var end: Double = 0
  @Field var activity: String = "hiit"
  @Field var energyKcal: Double? = nil
  /// [pausedAt, resumedAt] pairs; a pause with no resume runs to `end`.
  @Field var pauses: [[Double]] = []
  @Field var externalId: String = ""
  @Field var title: String = ""
}

public class RematchHealthModule: Module {
  private lazy var store = HKHealthStore()

  public func definition() -> ModuleDefinition {
    Name("RematchHealth")

    Function("isAvailable") { () -> Bool in
      HKHealthStore.isHealthDataAvailable()
    }

    Function("getAvailability") { () -> String in
      HKHealthStore.isHealthDataAvailable() ? "available" : "unsupported"
    }

    /// Only write access can be checked: HealthKit never says whether reading was allowed.
    Function("getAuthorizationStatus") { () -> String in
      self.workoutStatus()
    }

    AsyncFunction("requestAuthorization") { (promise: Promise) in
      guard HKHealthStore.isHealthDataAvailable() else {
        promise.resolve("unavailable")
        return
      }
      var share: Set<HKSampleType> = [HKObjectType.workoutType()]
      if let energy = HKQuantityType.quantityType(forIdentifier: .activeEnergyBurned) {
        share.insert(energy)
      }
      var read: Set<HKObjectType> = [HKObjectType.workoutType()]
      let quantities: [HKQuantityTypeIdentifier] = [
        .bodyMass, .heartRate, .restingHeartRate,
        .stepCount, .activeEnergyBurned, .appleExerciseTime,
        .distanceWalkingRunning, .distanceCycling, .distanceSwimming,
      ]
      for identifier in quantities {
        if let type = HKQuantityType.quantityType(forIdentifier: identifier) {
          read.insert(type)
        }
      }
      if let sleep = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) {
        read.insert(sleep)
      }
      self.store.requestAuthorization(toShare: share, read: read) { _, error in
        if let error = error {
          promise.reject("ERR_HEALTH_AUTH", error.localizedDescription)
          return
        }
        promise.resolve(self.workoutStatus())
      }
    }

    /// Most recent body mass in kilograms, or nil when there is none (or reading isn't allowed).
    AsyncFunction("getBodyMassKg") { (promise: Promise) in
      guard HKHealthStore.isHealthDataAvailable(),
            let mass = HKQuantityType.quantityType(forIdentifier: .bodyMass) else {
        promise.resolve(nil as Double?)
        return
      }
      let newest = NSSortDescriptor(key: HKSampleSortIdentifierEndDate, ascending: false)
      let query = HKSampleQuery(sampleType: mass, predicate: nil, limit: 1, sortDescriptors: [newest]) { _, samples, _ in
        let kg = (samples?.first as? HKQuantitySample)?.quantity.doubleValue(for: .gramUnit(with: .kilo))
        promise.resolve(kg)
      }
      self.store.execute(query)
    }

    /// Average, highest and lowest heart rate between two epoch-ms instants, or nil when there is no
    /// data (HealthKit also reports "no data" when reading isn't allowed).
    AsyncFunction("getHeartRate") { (start: Double, end: Double, promise: Promise) in
      self.heartRate(from: start, to: end, promise: promise)
    }

    /// Steps, active energy and exercise minutes of the last `days` calendar days, oldest first, today last.
    AsyncFunction("getDailyActivity") { (days: Int, promise: Promise) in
      self.dailyActivity(days: days, promise: promise)
    }

    /// Latest weight, resting heart rate and night of sleep; each is null when there is nothing to read.
    AsyncFunction("getVitals") { (promise: Promise) in
      self.vitals(promise: promise)
    }

    /// Workouts of every app that started in [start, end) (epoch ms), newest first.
    AsyncFunction("getWorkouts") { (start: Double, end: Double, promise: Promise) in
      self.workouts(from: start, to: end, promise: promise)
    }

    AsyncFunction("saveWorkout") { (workout: WorkoutRecord, promise: Promise) in
      self.save(workout, promise: promise)
    }

    AsyncFunction("deleteWorkout") { (id: String, externalId: String, promise: Promise) in
      self.deleteWorkout(id: id, externalId: externalId, promise: promise)
    }

    /// There is no public URL into the Health app's per-app settings; JavaScript opens the Health app itself.
    AsyncFunction("openSettings") { () -> Bool in
      false
    }
  }

  private func workoutStatus() -> String {
    guard HKHealthStore.isHealthDataAvailable() else { return "unavailable" }
    switch store.authorizationStatus(for: HKObjectType.workoutType()) {
    case .sharingAuthorized: return "authorized"
    case .sharingDenied: return "denied"
    default: return "notDetermined"
    }
  }

  private static func activityType(_ name: String) -> HKWorkoutActivityType {
    switch name {
    case "functionalStrength": return .functionalStrengthTraining
    case "traditionalStrength": return .traditionalStrengthTraining
    case "coreTraining": return .coreTraining
    case "flexibility": return .flexibility
    case "mixedCardio": return .mixedCardio
    case "crossTraining": return .crossTraining
    case "jumpRope": return .jumpRope
    case "warmup": return .preparationAndRecovery
    case "cooldown": return .cooldown
    default: return .highIntensityIntervalTraining
    }
  }

  // MARK: - Heart rate

  private func heartRate(from startMs: Double, to endMs: Double, promise: Promise) {
    let start = Date(timeIntervalSince1970: startMs / 1000)
    let end = Date(timeIntervalSince1970: endMs / 1000)
    guard HKHealthStore.isHealthDataAvailable(),
          end > start,
          let heartRate = HKQuantityType.quantityType(forIdentifier: .heartRate) else {
      promise.resolve(nil as [String: Int]?)
      return
    }
    let predicate = HKQuery.predicateForSamples(withStart: start, end: end, options: .strictStartDate)
    let query = HKStatisticsQuery(
      quantityType: heartRate,
      quantitySamplePredicate: predicate,
      options: [.discreteAverage, .discreteMax, .discreteMin]
    ) { _, statistics, _ in
      // An error here means "no data" or "not allowed"; both read as nothing to show.
      let bpm = HKUnit.count().unitDivided(by: .minute())
      guard let statistics = statistics,
            let average = statistics.averageQuantity()?.doubleValue(for: bpm),
            let maximum = statistics.maximumQuantity()?.doubleValue(for: bpm),
            let minimum = statistics.minimumQuantity()?.doubleValue(for: bpm) else {
        promise.resolve(nil as [String: Int]?)
        return
      }
      promise.resolve([
        "avgBpm": Int(average.rounded()),
        "maxBpm": Int(maximum.rounded()),
        "minBpm": Int(minimum.rounded()),
      ])
    }
    store.execute(query)
  }

  // MARK: - Daily activity

  private func dailyActivity(days: Int, promise: Promise) {
    let calendar = Calendar.current
    let now = Date()
    let today = calendar.startOfDay(for: now)
    let count = min(max(days, 1), 90)
    let starts: [Date] = (0..<count).reversed().map { offset in
      let day = calendar.date(byAdding: .day, value: -offset, to: today) ?? today
      return calendar.startOfDay(for: day)
    }
    let from = starts.first ?? today

    dailyTotals(.stepCount, unit: .count(), from: from, to: now, calendar: calendar) { steps in
      self.dailyTotals(.activeEnergyBurned, unit: .kilocalorie(), from: from, to: now, calendar: calendar) { energy in
        self.dailyTotals(.appleExerciseTime, unit: .minute(), from: from, to: now, calendar: calendar) { exercise in
          var result: [[String: Any]] = []
          for start in starts {
            result.append([
              "start": Self.epochMs(start),
              "steps": Self.orNull(steps[start]),
              "activeKcal": Self.orNull(energy[start]),
              "exerciseMin": Self.orNull(exercise[start]),
            ])
          }
          promise.resolve(result)
        }
      }
    }
  }

  /// Rounded sums per calendar day, keyed by the day's local midnight. HealthKit counts overlapping sources once.
  /// Days without data are missing; an error (which includes "not allowed") gives no days at all.
  private func dailyTotals(
    _ identifier: HKQuantityTypeIdentifier,
    unit: HKUnit,
    from start: Date,
    to end: Date,
    calendar: Calendar,
    completion: @escaping ([Date: Int]) -> Void
  ) {
    guard HKHealthStore.isHealthDataAvailable(),
          let type = HKQuantityType.quantityType(forIdentifier: identifier) else {
      completion([:])
      return
    }
    let query = HKStatisticsCollectionQuery(
      quantityType: type,
      quantitySamplePredicate: HKQuery.predicateForSamples(withStart: start, end: end, options: []),
      options: .cumulativeSum,
      anchorDate: start,
      intervalComponents: DateComponents(day: 1)
    )
    query.initialResultsHandler = { _, collection, _ in
      var totals: [Date: Int] = [:]
      for statistics in collection?.statistics() ?? [] {
        if let sum = statistics.sumQuantity() {
          totals[calendar.startOfDay(for: statistics.startDate)] = Int(sum.doubleValue(for: unit).rounded())
        }
      }
      completion(totals)
    }
    store.execute(query)
  }

  // MARK: - Vitals

  private func vitals(promise: Promise) {
    let bpm = HKUnit.count().unitDivided(by: .minute())
    latestSample(of: .bodyMass) { mass in
      self.latestSample(of: .restingHeartRate) { resting in
        self.lastNight { sleepMinutes, sleepEnd in
          let kg = mass.map { ($0.quantity.doubleValue(for: .gramUnit(with: .kilo)) * 10).rounded() / 10 }
          let restingBpm = resting.map { Int($0.quantity.doubleValue(for: bpm).rounded()) }
          let result: [String: Any] = [
            "bodyMassKg": Self.orNull(kg),
            "bodyMassAt": Self.orNull(mass.map { Self.epochMs($0.endDate) }),
            "restingBpm": Self.orNull(restingBpm),
            "restingBpmAt": Self.orNull(resting.map { Self.epochMs($0.endDate) }),
            "sleepMin": Self.orNull(sleepMinutes),
            "sleepEndedAt": Self.orNull(sleepEnd.map { Self.epochMs($0) }),
          ]
          promise.resolve(result)
        }
      }
    }
  }

  private func latestSample(of identifier: HKQuantityTypeIdentifier, completion: @escaping (HKQuantitySample?) -> Void) {
    guard HKHealthStore.isHealthDataAvailable(),
          let type = HKQuantityType.quantityType(forIdentifier: identifier) else {
      completion(nil)
      return
    }
    let newest = NSSortDescriptor(key: HKSampleSortIdentifierEndDate, ascending: false)
    let query = HKSampleQuery(sampleType: type, predicate: nil, limit: 1, sortDescriptors: [newest]) { _, samples, _ in
      completion(samples?.first as? HKQuantitySample)
    }
    store.execute(query)
  }

  /// Whole minutes asleep between 18:00 yesterday and now, and when that sleep ended. A watch and an app may both
  /// record the same night, so overlapping intervals count once.
  private func lastNight(completion: @escaping (Int?, Date?) -> Void) {
    let calendar = Calendar.current
    let now = Date()
    guard HKHealthStore.isHealthDataAvailable(),
          let type = HKObjectType.categoryType(forIdentifier: .sleepAnalysis),
          let yesterday = calendar.date(byAdding: .day, value: -1, to: now),
          let from = calendar.date(bySettingHour: 18, minute: 0, second: 0, of: yesterday) else {
      completion(nil, nil)
      return
    }
    let asleep: Set<Int> = [
      HKCategoryValueSleepAnalysis.asleepUnspecified.rawValue,
      HKCategoryValueSleepAnalysis.asleepCore.rawValue,
      HKCategoryValueSleepAnalysis.asleepDeep.rawValue,
      HKCategoryValueSleepAnalysis.asleepREM.rawValue,
    ]
    let oldest = NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)
    let query = HKSampleQuery(
      sampleType: type,
      predicate: HKQuery.predicateForSamples(withStart: from, end: now, options: []),
      limit: HKObjectQueryNoLimit,
      sortDescriptors: [oldest]
    ) { _, samples, _ in
      var seconds: TimeInterval = 0
      // Everything up to here is counted; samples come sorted by start, so only the part after it is new.
      var countedTo: Date?
      for sample in samples ?? [] {
        guard let category = sample as? HKCategorySample, asleep.contains(category.value) else { continue }
        let start = max(category.startDate, countedTo ?? from)
        let end = min(category.endDate, now)
        guard end > start else { continue }
        seconds += end.timeIntervalSince(start)
        countedTo = end
      }
      guard let sleepEnd = countedTo else {
        completion(nil, nil)
        return
      }
      completion(Int((seconds / 60).rounded()), sleepEnd)
    }
    store.execute(query)
  }

  // MARK: - Workouts

  private func workouts(from startMs: Double, to endMs: Double, promise: Promise) {
    let start = Date(timeIntervalSince1970: startMs / 1000)
    let end = Date(timeIntervalSince1970: endMs / 1000)
    guard HKHealthStore.isHealthDataAvailable(), end > start else {
      let none: [[String: Any]] = []
      promise.resolve(none)
      return
    }
    let newest = NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: false)
    let query = HKSampleQuery(
      sampleType: HKObjectType.workoutType(),
      predicate: HKQuery.predicateForSamples(withStart: start, end: end, options: .strictStartDate),
      limit: 200,
      sortDescriptors: [newest]
    ) { _, samples, _ in
      var result: [[String: Any]] = []
      for sample in samples ?? [] {
        guard let workout = sample as? HKWorkout, workout.startDate >= start, workout.startDate < end else { continue }
        result.append(Self.describe(workout))
      }
      promise.resolve(result)
    }
    store.execute(query)
  }

  private static func describe(_ workout: HKWorkout) -> [String: Any] {
    let source = workout.sourceRevision.source
    let distance = total(of: .distanceWalkingRunning, in: workout, unit: .meter())
      ?? total(of: .distanceCycling, in: workout, unit: .meter())
      ?? total(of: .distanceSwimming, in: workout, unit: .meter())
    return [
      "id": workout.uuid.uuidString,
      "start": epochMs(workout.startDate),
      "end": epochMs(workout.endDate),
      "activeMs": (workout.duration * 1000).rounded(),
      "kind": kind(of: workout.workoutActivityType),
      "energyKcal": orNull(total(of: .activeEnergyBurned, in: workout, unit: .kilocalorie())),
      "distanceM": orNull(distance),
      "source": source.name,
      "own": source.bundleIdentifier == Bundle.main.bundleIdentifier,
    ]
  }

  private static func total(of identifier: HKQuantityTypeIdentifier, in workout: HKWorkout, unit: HKUnit) -> Double? {
    guard let type = HKQuantityType.quantityType(forIdentifier: identifier) else { return nil }
    return workout.statistics(for: type)?.sumQuantity()?.doubleValue(for: unit)
  }

  /// HealthKit activity type → HealthWorkoutKind. Keep in step with workoutKind() in RematchHealthModule.kt.
  ///
  /// | kind     | HealthKit types                                                                              |
  /// |----------|----------------------------------------------------------------------------------------------|
  /// | strength | traditional and functional strength training, core training                                   |
  /// | hiit     | high intensity interval training, cross training                                             |
  /// | run      | running, wheelchair run pace                                                                 |
  /// | walk     | walking, hiking, wheelchair walk pace                                                        |
  /// | ride     | cycling, hand cycling                                                                        |
  /// | swim     | swimming                                                                                     |
  /// | combat   | boxing, kickboxing, martial arts, wrestling, fencing                                         |
  /// | mobility | yoga, pilates, flexibility, mind and body, tai chi, cooldown, preparation and recovery       |
  /// | cardio   | mixed cardio, elliptical, rowing, stairs, step training, jump rope, dance, fitness gaming    |
  /// | sport    | team, racket, ball, winter, water and outdoor sports, gymnastics, track and field            |
  /// | other    | barre, play, multisport and its transitions, other, anything newer                           |
  private static func kind(of type: HKWorkoutActivityType) -> String {
    if #available(iOS 17.0, *), type == .underwaterDiving {
      return "sport"
    }
    switch type {
    case .traditionalStrengthTraining, .functionalStrengthTraining, .coreTraining:
      return "strength"
    case .highIntensityIntervalTraining, .crossTraining:
      return "hiit"
    case .running, .wheelchairRunPace:
      return "run"
    case .walking, .hiking, .wheelchairWalkPace:
      return "walk"
    case .cycling, .handCycling:
      return "ride"
    case .swimming:
      return "swim"
    case .boxing, .kickboxing, .martialArts, .wrestling, .fencing:
      return "combat"
    case .yoga, .pilates, .flexibility, .mindAndBody, .taiChi, .cooldown, .preparationAndRecovery:
      return "mobility"
    // `dance`, `danceInspiredTraining` and `mixedMetabolicCardioTraining` are deprecated, but old workouts have them.
    case .mixedCardio, .mixedMetabolicCardioTraining, .elliptical, .rowing, .stairClimbing, .stairs, .stepTraining,
         .jumpRope, .dance, .danceInspiredTraining, .cardioDance, .socialDance, .fitnessGaming:
      return "cardio"
    case .americanFootball, .australianFootball, .baseball, .basketball, .cricket, .discSports, .handball, .hockey,
         .lacrosse, .rugby, .soccer, .softball, .volleyball:
      return "sport"
    case .badminton, .pickleball, .racquetball, .squash, .tableTennis, .tennis, .bowling, .golf:
      return "sport"
    case .crossCountrySkiing, .curling, .downhillSkiing, .skatingSports, .snowboarding, .snowSports:
      return "sport"
    case .paddleSports, .sailing, .surfingSports, .waterFitness, .waterPolo, .waterSports:
      return "sport"
    case .archery, .climbing, .equestrianSports, .fishing, .hunting, .gymnastics, .trackAndField:
      return "sport"
    default:
      return "other"
    }
  }

  // MARK: - Values for JavaScript

  private static func epochMs(_ date: Date) -> Double {
    (date.timeIntervalSince1970 * 1000).rounded()
  }

  /// Inside a dictionary a missing value has to be NSNull to reach JavaScript as null.
  private static func orNull<T>(_ value: T?) -> Any {
    guard let value = value else { return NSNull() }
    return value
  }

  // MARK: - Saving

  private func save(_ workout: WorkoutRecord, promise: Promise) {
    guard HKHealthStore.isHealthDataAvailable() else {
      promise.reject("ERR_HEALTH_UNAVAILABLE", "Health data is not available on this device.")
      return
    }
    let start = Date(timeIntervalSince1970: workout.start / 1000)
    let end = Date(timeIntervalSince1970: workout.end / 1000)
    guard end > start else {
      promise.reject("ERR_HEALTH_RANGE", "A workout must end after it starts.")
      return
    }
    guard !workout.externalId.isEmpty else {
      build(workout, start: start, end: end, promise: promise)
      return
    }
    // Saving is idempotent: JavaScript may hand over a session again (for example when it backfills after a
    // restore), and HealthKit has no upsert, so a workout this app already saved for that session is reused.
    queryWorkouts(matching: savedByThisApp(externalId: workout.externalId)) { existing, error in
      if let error = error {
        promise.reject("ERR_HEALTH_SAVE", error.localizedDescription)
        return
      }
      if let saved = existing.first {
        promise.resolve(saved.uuid.uuidString)
        return
      }
      self.build(workout, start: start, end: end, promise: promise)
    }
  }

  private func build(_ workout: WorkoutRecord, start: Date, end: Date, promise: Promise) {
    let configuration = HKWorkoutConfiguration()
    configuration.activityType = Self.activityType(workout.activity)
    configuration.locationType = .indoor
    let builder = HKWorkoutBuilder(healthStore: store, configuration: configuration, device: .local())

    var events: [HKWorkoutEvent] = []
    for pair in workout.pauses where pair.count >= 1 {
      let paused = Date(timeIntervalSince1970: pair[0] / 1000)
      guard paused > start, paused < end else { continue }
      events.append(HKWorkoutEvent(type: .pause, dateInterval: DateInterval(start: paused, duration: 0), metadata: nil))
      if pair.count >= 2 {
        let resumed = Date(timeIntervalSince1970: pair[1] / 1000)
        if resumed > paused, resumed < end {
          events.append(HKWorkoutEvent(type: .resume, dateInterval: DateInterval(start: resumed, duration: 0), metadata: nil))
        }
      }
    }

    var metadata: [String: Any] = [HKMetadataKeyIndoorWorkout: true]
    if !workout.externalId.isEmpty { metadata[HKMetadataKeyExternalUUID] = workout.externalId }
    if !workout.title.isEmpty { metadata[HKMetadataKeyWorkoutBrandName] = workout.title }

    var samples: [HKSample] = []
    if let kcal = workout.energyKcal, kcal > 0,
       let energy = HKQuantityType.quantityType(forIdentifier: .activeEnergyBurned),
       store.authorizationStatus(for: energy) == .sharingAuthorized {
      samples.append(HKQuantitySample(type: energy, quantity: HKQuantity(unit: .kilocalorie(), doubleValue: kcal), start: start, end: end))
    }

    let fail: (Error?) -> Void = { error in
      builder.discardWorkout()
      promise.reject("ERR_HEALTH_SAVE", error?.localizedDescription ?? "The workout could not be saved.")
    }

    builder.beginCollection(withStart: start) { ok, error in
      guard ok else { return fail(error) }
      // Energy and pauses are extras: the workout is still worth saving without them.
      builder.add(samples) { _, _ in
        builder.addWorkoutEvents(events) { _, _ in
          builder.addMetadata(metadata) { _, _ in
            builder.endCollection(withEnd: end) { ok, error in
              guard ok else { return fail(error) }
              builder.finishWorkout { saved, error in
                guard let saved = saved else { return fail(error) }
                promise.resolve(saved.uuid.uuidString)
              }
            }
          }
        }
      }
    }
  }

  // MARK: - Deleting

  /// Deletes the workout with this UUID or, failing that, every workout this app saved with this external id,
  /// together with the energy samples that were saved with it.
  private func deleteWorkout(id: String, externalId: String, promise: Promise) {
    guard HKHealthStore.isHealthDataAvailable() else {
      promise.resolve(false)
      return
    }
    findWorkouts(id: id, externalId: externalId) { workouts, error in
      if let error = error {
        promise.reject("ERR_HEALTH_DELETE", error.localizedDescription)
        return
      }
      guard !workouts.isEmpty else {
        promise.resolve(false)
        return
      }
      self.delete(workouts, promise: promise)
    }
  }

  private func findWorkouts(id: String, externalId: String, completion: @escaping ([HKWorkout], Error?) -> Void) {
    let byExternalId: () -> Void = {
      guard !externalId.isEmpty else { return completion([], nil) }
      self.queryWorkouts(matching: self.savedByThisApp(externalId: externalId), completion: completion)
    }
    guard let uuid = UUID(uuidString: id) else { return byExternalId() }
    queryWorkouts(matching: HKQuery.predicateForObject(with: uuid)) { workouts, error in
      if let error = error { return completion([], error) }
      if workouts.isEmpty { byExternalId() } else { completion(workouts, nil) }
    }
  }

  /// Workouts this app saved for one REMATCH session.
  private func savedByThisApp(externalId: String) -> NSPredicate {
    NSCompoundPredicate(andPredicateWithSubpredicates: [
      HKQuery.predicateForObjects(withMetadataKey: HKMetadataKeyExternalUUID, allowedValues: [externalId]),
      HKQuery.predicateForObjects(from: HKSource.default()),
    ])
  }

  /// With write-only access HealthKit still returns the workouts this app saved itself.
  private func queryWorkouts(matching predicate: NSPredicate, completion: @escaping ([HKWorkout], Error?) -> Void) {
    let query = HKSampleQuery(
      sampleType: HKObjectType.workoutType(),
      predicate: predicate,
      limit: HKObjectQueryNoLimit,
      sortDescriptors: nil
    ) { _, samples, error in
      completion(samples?.compactMap { $0 as? HKWorkout } ?? [], error)
    }
    store.execute(query)
  }

  /// Deletes the workouts one after another; resolves true after the last one, rejects on the first failure.
  private func delete(_ workouts: [HKWorkout], promise: Promise) {
    guard let workout = workouts.first else {
      promise.resolve(true)
      return
    }
    let rest = Array(workouts.dropFirst())
    deleteEnergy(of: workout) { error in
      if let error = error {
        promise.reject("ERR_HEALTH_DELETE", error.localizedDescription)
        return
      }
      self.store.delete(workout) { ok, error in
        guard ok else {
          promise.reject("ERR_HEALTH_DELETE", error?.localizedDescription ?? "The workout could not be deleted.")
          return
        }
        self.delete(rest, promise: promise)
      }
    }
  }

  /// Deleting a workout leaves its samples behind, so the energy saved with it goes first.
  /// Energy is only ever saved while sharing it is authorized, so without that there is nothing of ours to delete.
  private func deleteEnergy(of workout: HKWorkout, completion: @escaping (Error?) -> Void) {
    guard let energy = HKQuantityType.quantityType(forIdentifier: .activeEnergyBurned),
          store.authorizationStatus(for: energy) == .sharingAuthorized else {
      completion(nil)
      return
    }
    store.deleteObjects(of: energy, predicate: HKQuery.predicateForObjects(from: workout)) { _, _, error in
      if let error = error, (error as? HKError)?.code != .errorNoData {
        completion(error)
      } else {
        completion(nil)
      }
    }
  }
}
