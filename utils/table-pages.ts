// Keeps a paged table's page number inside the list it is describing. A row leaving the list —
// a stuck invoice finished, a fee marked paid under the Unpaid filter — can empty the page the
// reader is on, and a blank table reads as the list having broken rather than as having moved
// past the end of it.
//
// Lives outside TablePager because the pager is only mounted while its section has rows: a
// section that empties completely unmounts its pager, and the page number has to be corrected
// anyway for when rows come back.
export function clampPage(page: number, total: number, pageSize: number): number {
  const lastPage = Math.max(1, Math.ceil(total / Math.max(1, pageSize)))
  return Math.min(Math.max(1, page), lastPage)
}
