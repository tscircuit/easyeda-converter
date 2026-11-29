export const categoryValueContainsPushbutton = (
  categoryInput: unknown,
): boolean => {
  const categoryStrings: string[] = []
  const pendingInputs: unknown[] = [categoryInput]

  while (pendingInputs.length > 0) {
    const currentInput = pendingInputs.pop()
    if (typeof currentInput === "string") {
      categoryStrings.push(currentInput.toLowerCase())
    } else if (Array.isArray(currentInput)) {
      pendingInputs.push(...currentInput)
    } else if (currentInput && typeof currentInput === "object") {
      pendingInputs.push(...Object.values(currentInput))
    }
  }

  if (
    categoryStrings.some(
      (category) =>
        /analog[\s-]+switch/.test(category) ||
        /multiplex/.test(category) ||
        /switching\s+diodes?/.test(category) ||
        /\bics?\b/.test(category) ||
        /\bpmic\b/.test(category) ||
        /\b(?:power[\s-]+distribution|load)[\s-]+switch(?:es)?\b/.test(
          category,
        ) ||
        /\b(?:controllers?|supervisors?|regulators?|drivers?)\b/.test(category),
    )
  ) {
    return false
  }

  return categoryStrings.some(
    (category) =>
      /push\s*buttons?/.test(category) ||
      /pushbuttons?/.test(category) ||
      /tact(?:ile)?\s+switch(?:es)?/.test(category) ||
      /keyboard\s+(?:switch(?:es)?|shaft)/.test(category) ||
      /mechanical\s+keyboard\s+shaft/.test(category) ||
      /\bkey[-_\s]+(?:th|smd)(?:\b|[_-])/.test(category),
  )
}
