/** A system score is kept only when the AI returned at least one factor. Otherwise the row stays unscored. */
export function shouldKeepSystemScore(input: { aiAvailable: boolean; suggestedFactors: number }) {
  return input.aiAvailable && input.suggestedFactors > 0;
}
