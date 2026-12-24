// © 2026 aiaiaiai · aiaiaiai.org
// SPDX-License-Identifier: MPL-2.0
const esc = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
export function format(s) {
  return esc(s)
    .split(/\n{2,}/)
    .map((p) =>
      p === "***"
        ? "<center>⁂</center>"
        : p.startsWith("# ")
          ? "<h3>" + p.slice(2) + "</h3>"
          : p.startsWith("*")
            ? "<p><i>" + p.slice(1, -1) + "</i></p>"
            : "<p>" + p.replace(/ *\n/g, "<br>") + "</p>",
    )
    .join("");
}
