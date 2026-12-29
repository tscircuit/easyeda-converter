export const categoryValueContainsConnector = (value: unknown): boolean => {
  if (typeof value === "string") {
    return /(^|[^a-z])connectors?([^a-z]|$)/i.test(value)
  }

  if (Array.isArray(value)) {
    return value.some(categoryValueContainsConnector)
  }

  if (value && typeof value === "object") {
    return Object.values(value).some(categoryValueContainsConnector)
  }

  return false
}
