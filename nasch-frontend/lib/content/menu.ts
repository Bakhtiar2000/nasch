/** An https address leaves the site; everything else is one of our paths. */
export const isExternal = (href: string) => /^https:\/\//i.test(href);
