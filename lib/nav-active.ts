/** True when this sidebar link is the current page, without also lighting up a shorter parent link. */
export function isNavActive(pathname: string, href: string, hrefs: readonly string[]): boolean {
  if (pathname === href) return true
  if (href === '/dashboard') return false
  if (!pathname.startsWith(`${href}/`)) return false
  const coveredByChild = hrefs.some(
    (other) =>
      other !== href &&
      other.startsWith(`${href}/`) &&
      (pathname === other || pathname.startsWith(`${other}/`))
  )
  return !coveredByChild
}
