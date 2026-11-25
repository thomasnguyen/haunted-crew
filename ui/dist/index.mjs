import { jsxs as l, Fragment as A, jsx as e } from "react/jsx-runtime";
import { useAppInfo as U, useAppApi as E } from "@kirocrew/app-sdk";
import { PageHeader as L, Btn as P, StatCard as g, ErrorNotice as w, Skeleton as R, Modal as F, Card as I, CardTitle as B, Badge as N, EmptyState as O } from "@kirocrew/app-sdk/ui";
import { useState as m, useCallback as j, useEffect as v, useRef as H } from "react";
const k = "/api/apps/haunted-crew", M = 3e4, T = (r, t) => `${k}/picture?project=${encodeURIComponent(r)}&file=${encodeURIComponent(t)}`, y = (r) => (r.split("/").pop() ?? r).replace(/^compare-/, "").replace(/\.png$/, ""), q = (r) => /^https?:\/\//i.test(r), V = (r) => r === "passed" ? "ok" : r === "failed" ? "err" : "muted", W = (r) => r === "PASS" ? "ok" : r === "FAIL" ? "err" : "muted", _ = (r) => r.flatMap((t) => t.lanes ?? []);
function C() {
  const r = E(), t = H(r);
  return t.current = r, t;
}
function z({ project: r, file: t, label: i, onOpen: a }) {
  const h = C(), [o, f] = m(null), [b, p] = m(!1);
  return v(() => {
    let n = null, d = !1;
    return p(!1), h.current.raw(T(r, t)).then((c) => c.blob()).then((c) => {
      d || (n = URL.createObjectURL(c), f(n));
    }).catch(() => !d && p(!0)), () => {
      d = !0, n && URL.revokeObjectURL(n);
    };
  }, [h, r, t]), b ? /* @__PURE__ */ l("div", { className: "text-xs text-muted", children: [
    "Picture for ",
    i,
    " could not be loaded."
  ] }) : o ? /* @__PURE__ */ e(
    "button",
    {
      type: "button",
      className: "block w-full text-left bg-transparent border border-border rounded-md p-1 cursor-pointer",
      onClick: () => a({ url: o, title: i }),
      "aria-label": `Open the ${i} comparison full size`,
      children: /* @__PURE__ */ e("img", { src: o, alt: `Before and after, ${i}`, className: "block w-full h-auto rounded-sm" })
    }
  ) : /* @__PURE__ */ e(R, { rows: 3 });
}
function D({ project: r, lane: t, onOpen: i }) {
  return /* @__PURE__ */ l(I, { className: "mb-3.5", children: [
    /* @__PURE__ */ l("div", { className: "flex items-start justify-between gap-3 flex-wrap", children: [
      /* @__PURE__ */ l("div", { className: "min-w-0", children: [
        /* @__PURE__ */ e(B, { children: t.name }),
        /* @__PURE__ */ e("div", { className: "text-sm text-muted", children: t.title })
      ] }),
      /* @__PURE__ */ e(N, { variant: V(t.status), children: t.status })
    ] }),
    t.acceptance.length > 0 && /* @__PURE__ */ e("ul", { className: "list-none p-0 mt-3 mb-0 flex flex-col gap-1.5", children: t.acceptance.map((a) => /* @__PURE__ */ l("li", { className: "flex items-start gap-2 text-sm", children: [
      /* @__PURE__ */ e(N, { variant: W(a.verdict), children: a.verdict ?? "not yet" }),
      /* @__PURE__ */ e("span", { className: "min-w-0", children: a.line })
    ] }, a.line)) }),
    t.compares.length > 0 && /* @__PURE__ */ e("div", { className: "grid gap-3 mt-3 grid-cols-[repeat(auto-fit,minmax(260px,1fr))]", children: t.compares.map((a) => /* @__PURE__ */ l("div", { children: [
      /* @__PURE__ */ e("div", { className: "text-xs text-muted mb-1", children: y(a) }),
      /* @__PURE__ */ e(z, { project: r, file: a, label: `${t.name}, ${y(a)}`, onOpen: i })
    ] }, `${a}:${t.updated ?? 0}`)) }),
    t.pr && /* @__PURE__ */ l("div", { className: "mt-3 text-sm", children: [
      "Pull request:",
      " ",
      q(t.pr) ? /* @__PURE__ */ e("a", { href: t.pr, target: "_blank", rel: "noopener noreferrer", className: "text-accent underline", children: t.pr }) : t.pr
    ] })
  ] });
}
function G() {
  return /* @__PURE__ */ e(
    O,
    {
      icon: "👻",
      title: "No project is set up yet",
      subtitle: "Try the crew on the sample bakery site. Replace <app> with the folder this app was installed from.",
      action: /* @__PURE__ */ e("pre", { className: "text-left text-xs bg-card border border-border rounded-md px-3 py-2 m-0 overflow-x-auto", children: `node <app>/bin/haunt.mjs demo /tmp/hollow-lane
cd /tmp/hollow-lane
node .crew/bin/line.mjs evening-hours` })
    }
  );
}
function Y() {
  const r = C(), t = U(), i = (t == null ? void 0 : t.active) !== !1, [a, h] = m(null), [o, f] = m(null), [b, p] = m(!1), [n, d] = m(null), c = j(async () => {
    p(!0);
    try {
      const s = await r.current.get(`${k}/projects`);
      h(Array.isArray(s == null ? void 0 : s.projects) ? s.projects : []), f(null);
    } catch (s) {
      f(String((s == null ? void 0 : s.message) ?? s));
    } finally {
      p(!1);
    }
  }, [r]);
  v(() => {
    c();
  }, [c]), v(() => {
    if (!i) return;
    const s = setInterval(c, M);
    return () => clearInterval(s);
  }, [i, c]);
  const S = a ? _(a) : [], x = (...s) => S.filter((u) => s.includes(u.status)).length;
  return /* @__PURE__ */ l(A, { children: [
    /* @__PURE__ */ e(
      L,
      {
        title: "The Haunted Crew",
        subtitle: "Every change goes down the line: brief, build in its own worktree, picture review, pull request. Nothing merges itself.",
        actions: /* @__PURE__ */ e(P, { onClick: c, disabled: b, children: b ? "Refreshing…" : "Refresh" })
      }
    ),
    /* @__PURE__ */ l("div", { className: "px-6 pb-8 overflow-y-auto flex-1 min-h-0", children: [
      /* @__PURE__ */ l("div", { className: "grid gap-3.5 grid-cols-[repeat(auto-fit,minmax(150px,1fr))] mb-6", children: [
        /* @__PURE__ */ e(g, { label: "Lanes in review", value: a ? x("built") : "–" }),
        /* @__PURE__ */ e(g, { label: "Passed", value: a ? x("passed", "pr-preview") : "–", accent: !0 }),
        /* @__PURE__ */ e(g, { label: "Failed", value: a ? x("failed") : "–" }),
        /* @__PURE__ */ e(g, { label: "PRs open", value: a ? x("pr") : "–" })
      ] }),
      o && /* @__PURE__ */ e(w, { message: o }),
      !a && !o && /* @__PURE__ */ e(R, { rows: 4 }),
      a && a.length === 0 && /* @__PURE__ */ e(G, {}),
      a == null ? void 0 : a.map((s) => /* @__PURE__ */ l("section", { className: "mb-6", children: [
        /* @__PURE__ */ l("div", { className: "flex items-baseline gap-2 mb-2", children: [
          /* @__PURE__ */ e("h2", { className: "text-base font-semibold m-0", children: s.name }),
          /* @__PURE__ */ e("span", { className: "text-xs text-muted truncate", children: s.path })
        ] }),
        s.error && /* @__PURE__ */ e(w, { message: s.error }),
        !s.error && (s.lanes ?? []).length === 0 && /* @__PURE__ */ e("div", { className: "text-sm text-muted", children: "No briefs and no lanes yet." }),
        [...s.lanes ?? []].sort((u, $) => ($.updated ?? 0) - (u.updated ?? 0)).map((u) => /* @__PURE__ */ e(D, { project: s.path, lane: u, onOpen: d }, u.name))
      ] }, s.path))
    ] }),
    /* @__PURE__ */ e(F, { open: n !== null, onClose: () => d(null), title: (n == null ? void 0 : n.title) ?? "", maxWidth: 1400, children: n && /* @__PURE__ */ e("img", { src: n.url, alt: n.title, className: "block max-w-full h-auto mx-auto" }) })
  ] });
}
export {
  Y as default
};
