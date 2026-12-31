/** A picture with something to say is read out. One that only keeps a name company is not. */
export const pictured = (label?: string) => (label ? ({ accessible: true, accessibilityRole: 'image', accessibilityLabel: label } as const) : ({ 'aria-hidden': true } as const));
