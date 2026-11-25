import { jsxs as l, Fragment as E, jsx as t } from "react/jsx-runtime";
import { useAppInfo as P, useAppApi as U } from "@kirocrew/app-sdk";
import { PageHeader as I, Btn as L, StatCard as g, ErrorNotice as w, Skeleton as R, Modal as F, Card as O, CardTitle as B, Badge as N, EmptyState as W } from "@kirocrew/app-sdk/ui";
import { useState as u, useCallback as j, useEffect as v, useRef as C } from "react";
const k = "/api/apps/haunted-crew", H = 3e4, T = (r, e) => `${k}/picture?project=${encodeURIComponent(r)}&file=${encodeURIComponent(e)}`, y = (r) => (r.split("/").pop() ?? r).replace(/^compare-/, "").replace(/\.png$/, ""), _ = (r) => /^https?:\/\//i.test(r), z = (r) => r === "passed" ? "ok" : r === "failed" ? "err" : "muted", M = (r) => r === "PASS" ? "ok" : r === "FAIL" ? "err" : "muted", q = (r) => r.flatMap((e) => e.lanes ?? []);
function S() {
  const r = U(), e = C(r);
  return e.current = r, e;
}
const D = 1e3;
function V() {
  const r = C(null), [e, o] = u(!1);
  return v(() => {
    const n = r.current;
    if (!n || typeof ResizeObserver > "u") return;
    const d = new ResizeObserver(([i]) => o(i.contentRect.width > D));
    return d.observe(n), () => d.disconnect();
  }, []), [r, e];
}
function X({ project: r, file: e, label: o, onOpen: n }) {
  const d = S(), [i, a] = u(null), [b, f] = u(!1);
  return v(() => {
    let c = null, p = !1;
    return f(!1), d.current.raw(T(r, e)).then((m) => m.blob()).then((m) => {
      p || (c = URL.createObjectURL(m), a(c));
    }).catch(() => !p && f(!0)), () => {
      p = !0, c && URL.revokeObjectURL(c);
    };
  }, [d, r, e]), b ? /* @__PURE__ */ l("div", { className: "text-xs text-muted", children: [
    "Picture for ",
    o,
    " could not be loaded."
  ] }) : i ? /* @__PURE__ */ t(
    "button",
    {
      type: "button",
      className: "block w-full text-left bg-transparent border border-border rounded-md p-1 cursor-pointer",
      onClick: () => n({ url: i, title: o }),
      "aria-label": `Open the ${o} comparison full size`,
      children: /* @__PURE__ */ t(
        "img",
        {
          src: i,
          alt: `Before and after, ${o}`,
          className: "block mx-auto rounded-sm",
          style: { maxWidth: "100%", maxHeight: 360, objectFit: "contain" }
        }
      )
    }
  ) : /* @__PURE__ */ t(R, { rows: 3 });
}
function G({ project: r, lane: e, onOpen: o }) {
  const [n, d] = V(), i = e.acceptance.length > 0 && e.compares.length > 0;
  return /* @__PURE__ */ l(O, { className: "mb-3.5", children: [
    /* @__PURE__ */ l("div", { className: "flex items-start justify-between gap-3 flex-wrap", children: [
      /* @__PURE__ */ l("div", { className: "min-w-0", children: [
        /* @__PURE__ */ t(B, { children: e.name }),
        /* @__PURE__ */ t("div", { className: "text-sm text-muted", children: e.title })
      ] }),
      /* @__PURE__ */ t(N, { variant: z(e.status), children: e.status })
    ] }),
    /* @__PURE__ */ l(
      "div",
      {
        ref: n,
        className: "mt-3",
        style: d && i ? { display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.4fr)", gap: 24, alignItems: "start" } : void 0,
        children: [
          e.acceptance.length > 0 && /* @__PURE__ */ t("ul", { className: "list-none p-0 m-0 flex flex-col gap-1.5", children: e.acceptance.map((a) => /* @__PURE__ */ l("li", { className: "flex items-start gap-2 text-sm", children: [
            /* @__PURE__ */ t(N, { variant: M(a.verdict), children: a.verdict ?? "not yet" }),
            /* @__PURE__ */ t("span", { className: "min-w-0", children: a.line })
          ] }, a.line)) }),
          e.compares.length > 0 && /* @__PURE__ */ t(
            "div",
            {
              className: d && i ? "" : e.acceptance.length > 0 ? "mt-3" : "",
              style: { display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" },
              children: e.compares.map((a) => /* @__PURE__ */ l("div", { className: "min-w-0", children: [
                /* @__PURE__ */ t(X, { project: r, file: a, label: `${e.name}, ${y(a)}`, onOpen: o }),
                /* @__PURE__ */ t("div", { className: "text-xs text-muted mt-1 text-center", children: y(a) })
              ] }, `${a}:${e.updated ?? 0}`))
            }
          )
        ]
      }
    ),
    e.pr && /* @__PURE__ */ l("div", { className: "mt-3 text-sm", children: [
      "Pull request:",
      " ",
      _(e.pr) ? /* @__PURE__ */ t("a", { href: e.pr, target: "_blank", rel: "noopener noreferrer", className: "text-accent underline", children: e.pr }) : e.pr
    ] })
  ] });
}
function J() {
  return /* @__PURE__ */ t(
    W,
    {
      icon: "👻",
      title: "No project is set up yet",
      subtitle: "Try the crew on the sample bakery site. Replace <app> with the folder this app was installed from.",
      action: /* @__PURE__ */ t("pre", { className: "text-left text-xs bg-card border border-border rounded-md px-3 py-2 m-0 overflow-x-auto", children: `node <app>/bin/haunt.mjs demo /tmp/hollow-lane
cd /tmp/hollow-lane
node .crew/bin/line.mjs evening-hours` })
    }
  );
}
function ee() {
  const r = S(), e = P(), o = (e == null ? void 0 : e.active) !== !1, [n, d] = u(null), [i, a] = u(null), [b, f] = u(!1), [c, p] = u(null), m = j(async () => {
    f(!0);
    try {
      const s = await r.current.get(`${k}/projects`);
      d(Array.isArray(s == null ? void 0 : s.projects) ? s.projects : []), a(null);
    } catch (s) {
      a(String((s == null ? void 0 : s.message) ?? s));
    } finally {
      f(!1);
    }
  }, [r]);
  v(() => {
    m();
  }, [m]), v(() => {
    if (!o) return;
    const s = setInterval(m, H);
    return () => clearInterval(s);
  }, [o, m]);
  const $ = n ? q(n) : [], x = (...s) => $.filter((h) => s.includes(h.status)).length;
  return /* @__PURE__ */ l(E, { children: [
    /* @__PURE__ */ t(
      I,
      {
        title: "The Haunted Crew",
        subtitle: "Every change goes down the line: brief, build in its own worktree, picture review, pull request. Nothing merges itself.",
        actions: /* @__PURE__ */ t(L, { onClick: m, disabled: b, children: b ? "Refreshing…" : "Refresh" })
      }
    ),
    /* @__PURE__ */ l("div", { className: "px-6 pb-8 overflow-y-auto flex-1 min-h-0", children: [
      /* @__PURE__ */ l("div", { className: "grid gap-3.5 grid-cols-[repeat(auto-fit,minmax(150px,1fr))] mb-6", children: [
        /* @__PURE__ */ t(g, { label: "Lanes in review", value: n ? x("built") : "–" }),
        /* @__PURE__ */ t(g, { label: "Passed", value: n ? x("passed", "pr-preview") : "–", accent: !0 }),
        /* @__PURE__ */ t(g, { label: "Failed", value: n ? x("failed") : "–" }),
        /* @__PURE__ */ t(g, { label: "PRs open", value: n ? x("pr") : "–" })
      ] }),
      i && /* @__PURE__ */ t(w, { message: i }),
      !n && !i && /* @__PURE__ */ t(R, { rows: 4 }),
      n && n.length === 0 && /* @__PURE__ */ t(J, {}),
      n == null ? void 0 : n.map((s) => /* @__PURE__ */ l("section", { className: "mb-6", children: [
        /* @__PURE__ */ l("div", { className: "flex items-baseline gap-2 mb-2", children: [
          /* @__PURE__ */ t("h2", { className: "text-base font-semibold m-0", children: s.name }),
          /* @__PURE__ */ t("span", { className: "text-xs text-muted truncate", children: s.path })
        ] }),
        s.error && /* @__PURE__ */ t(w, { message: s.error }),
        !s.error && (s.lanes ?? []).length === 0 && /* @__PURE__ */ t("div", { className: "text-sm text-muted", children: "No briefs and no lanes yet." }),
        [...s.lanes ?? []].sort((h, A) => (A.updated ?? 0) - (h.updated ?? 0)).map((h) => /* @__PURE__ */ t(G, { project: s.path, lane: h, onOpen: p }, h.name))
      ] }, s.path))
    ] }),
    /* @__PURE__ */ t(F, { open: c !== null, onClose: () => p(null), title: (c == null ? void 0 : c.title) ?? "", maxWidth: 1400, children: c && /* @__PURE__ */ t("img", { src: c.url, alt: c.title, className: "block max-w-full h-auto mx-auto" }) })
  ] });
}
export {
  ee as default
};
