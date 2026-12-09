/** A request-body field as a string. JSON can carry any type; anything but a string reads as ''. */
export function textOf(value: unknown): string {
  return typeof value === 'string' ? value : ''
}
