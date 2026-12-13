import { createHash } from "node:crypto"
import { readFile, writeFile } from "node:fs/promises"
import { Script } from "node:vm"

const locales = "en ru es fr de it zh zht ja ko ar hi tr uk".split(" ")

// 1.3.3 ships compiled Solid templates, not a catalog. Patch only the pinned
// desktop entry during staging, before the server calculates its bundle digest.
export async function localizeQuota(file) {
  const source = await readFile(file, "utf8")
  if (
    createHash("sha256").update(source).digest("hex") !==
    "d4eee7c98d0a09e2cc4ae2a021defb2f2dff0c32860eab0a7bbe49dde93c1ef1"
  )
    throw new Error("Quota GUI changed: review the desktop localization adapter")

  const catalog = Object.fromEntries(
    await Promise.all(
      locales.map(async (locale) => {
        const messages = JSON.parse(await readFile(new URL(`./i18n/${locale}.json`, import.meta.url), "utf8"))
        return [locale, messages]
      }),
    ),
  )
  const labels = Object.keys(catalog.en)
  const parameters = (text) => (text.match(/\{\{\w+\}\}/g) ?? []).sort().join()
  for (const locale of locales) {
    for (const label of labels) {
      const text = catalog[locale][label]
      if (!text?.trim() || parameters(text) !== parameters(label))
        throw new Error(`Invalid quota translation: ${locale} ${label}`)
    }
  }

  // Only UI literals. In particular, "24h", "used" and "remaining" also
  // appear as RPC values and must never be translated in state or requests.
  const values = [
    "24h",
    "used",
    "remaining",
    "active",
    "available",
    "tokens",
    "partial",
    "Unlimited",
    "critical",
    "warning",
  ]
  const literals = labels.filter((key) => !values.includes(key))
  const pattern = literals.map((key) => key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")
  const code = source
    // Both the foreground toast and the native notification use this dispatcher.
    .replace("function kx(e,t,n){return", "function kx(e,t,n){e=quotaNotice(e);return")
    // Keep the dashboard click intact. Mount the host's session-scoped action
    // inside the existing rings preview, using its own dismissal lifecycle.
    // Keep the 28px hit area, but inset the artwork and peak dot. Reserve
    // the strip's outer margins before deciding how many rings will fit.
    .replace(".qg-slot-strip{flex:none;", ".qg-slot-strip{margin-inline:4px;flex:none;")
    .replace("t(Rx(e))", "t(Math.max(0,Rx(e)-8))")
    .replace(
      ".qg-slot-token__svg{width:28px;height:28px;position:absolute;inset:0;overflow:visible}",
      ".qg-slot-token__svg{width:24px;height:24px;position:absolute;inset:2px;overflow:hidden}",
    )
    .replace(".qg-slot-token__peak{top:-2px;", ".qg-slot-token__peak{top:1px;")
    .replace("position:absolute;inset-inline-end:-2px}", "position:absolute;inset-inline-end:1px}")
    // The preview lists every card. Track the ring by card ID, independently
    // of which login is active, and clear the marker on the overflow chip.
    .replace("function IS(r){", "function IS(r){const [ring,setRing]=(0,n.createSignal)();")
    // Measure the full list, not the height just capped by the previous
    // ResizeObserver pass. Otherwise a long preview alternates every frame.
    .replace(
      "content:{width:a.width,height:a.height},viewport:{width:window.innerWidth,height:window.innerHeight},placement:`bottom-start`,gutter:NS",
      "content:{width:a.width,height:Math.max(a.height,n.scrollHeight)},viewport:{width:window.innerWidth,height:window.innerHeight},placement:`bottom-start`,gutter:NS",
    )
    // The pinned panel uses a dark surface even in a light host window.
    // Keep host controls legible on that surface and size them to translations.
    .replace(".qg-slot-preview-layer{", `
      .qg-slot-preview-layer>div{background:var(--qg-surface);border:1px solid var(--qg-border-strong);border-radius:10px;overflow:hidden}
      .qg-slot-preview-layer .qg-slot-preview{max-height:none;overflow:visible;border:0;box-shadow:none}
      .qg-slot-preview-layer .qg-slot-preview+div{position:sticky;bottom:0;background:var(--qg-surface);padding:8px;margin:0;border-top:1px solid var(--qg-border-strong)}
      .qg-slot-preview-layer button[data-component=button-v2]{color:var(--qg-text);background:var(--qg-surface-raised);box-shadow:inset 0 0 0 1px var(--qg-border-strong)}
      .qg-slot-preview-layer button[data-component=button-v2]:hover{background:var(--qg-border-strong)}
      .qg-native .qg-segmented[data-slot]{background:var(--qg-surface);box-shadow:0 0 0 1px var(--qg-border-strong);width:max-content;height:auto;flex-wrap:wrap}
      .qg-native .qg-segmented button[data-slot]{color:var(--qg-text-secondary);flex:1 0 auto;padding-inline:8px}
      .qg-native .qg-segmented button[data-slot]:hover{color:var(--qg-text)}
      .qg-native .qg-segmented button[data-slot][data-selected]{background:var(--qg-border-strong);color:var(--qg-text);font-weight:600}
      .qg-slot-preview-layer{`)
    .replace("SS,(0,e.mergeProps)({get cards()", "SS,(0,e.mergeProps)({setRing,indicator:r.input.quotaIndicator,get cards()")
    // Keep the upstream observer, model, sizing and preview state. Codeberth
    // owns the buttons. Other clients of a shared server keep the stock strip.
    .replace("function SS(t){", `function SS(t){
      if(t.indicator)return t.indicator({
        get cards(){return t.cards.slice(0,t.visibleCount)},
        get overflow(){return t.overflowVisible?t.hiddenCount:0},
        get description(){return t.previewOpen?t.previewId:undefined},
        get maxWidth(){return t.maxWidth},
        get hidden(){return t.hidden},
        logo:providerId=>(0,e.createComponent)(ji,{providerId,class:"qg-slot-token__logo"}),
        peakLabel:peak=>quotaCopy[peak==="now"?"Peak now":"Peak within an hour"],
        rootRef:t.rootRef,setRing:t.setRing,onOpenPanel:t.onOpenPanel,
        onFocusIn:t.onFocusIn,onFocusOut:t.onFocusOut,onEscape:t.onEscape,
        onPointerEnter:t.onPointerEnter,onPointerLeave:t.onPointerLeave
      });`)
    .replace("var i=gS();return", "var i=gS();i.onpointerenter=i.onfocus=()=>t.setRing(r.cardId);return")
    .replace("var n=mS();return", "var n=mS();n.onpointerenter=n.onfocus=()=>t.setRing(void 0);return")
    .replace(
      "LS,{anchor:()=>m,id:l,",
      "LS,{ring,strategy:r.input.subscriptionAction?.(()=>c.close(),()=>{c.close();r.onOpenPanel(r.input.session)}),anchor:()=>m,id:l,",
    )
    .replace("FS,{get id(){return t.id}", "FS,{ring:t.ring,get id(){return t.id}")
    .replace(
      "var a=DS(),o=a.firstChild,s=o.firstChild,c=o.nextSibling;return",
      "var a=DS(),o=a.firstChild,s=o.firstChild,c=o.nextSibling;(0,e.effect)(()=>{if(t.ring()===r.cardId)a.dataset.ring=quotaRing(r,t.cards,r.accountLabel&&Zd(r.providerLabel,r.accountLabel));else delete a.dataset.ring});return",
    )
    .replace(
      ".qg-slot-preview__card+.qg-slot-preview__card{",
      ".qg-slot-preview__card[data-ring]{border-inline-start:2px solid var(--qg-text);padding-inline-start:8px}.qg-slot-preview__card[data-ring]::before{content:attr(data-ring);font-weight:600;color:var(--qg-text);display:block;overflow-wrap:anywhere;margin-bottom:4px}.qg-slot-preview__card+.qg-slot-preview__card{",
    )
    .replace(
      "e.providerLabel,e.planLabel,e.accountLabel].filter",
      "e.providerLabel,e.planLabel,e.accountLabel&&Zd(e.providerLabel,e.accountLabel)].filter",
    )
    .replace(
      "get nowMs(){return t.nowMs}})),(0,e.effect)(t=>{var i=`${a()}px`",
      "get nowMs(){return t.nowMs}})),t.strategy&&r.append(t.strategy),(0,e.effect)(t=>{var i=`${a()}px`",
    )
    // The plugin caps metrics at half a row and reserves 210px for the
    // numeric columns even when the dashboard is in a narrow split pane.
    .replace(/(\.qg-cache-metrics\{[^}]*?)white-space:nowrap/, "$1overflow-wrap:anywhere;white-space:normal")
    .replace(".qg-cache-tooltip{", ".qg-cache-tooltip{overflow-wrap:anywhere;")
    .replace(".qg-breakdown__head{", ".qg-breakdown__head{overflow-wrap:anywhere;")
    .replaceAll("minmax(0,1fr) 118px 92px", "minmax(0,1fr) min(118px,35%) min(92px,28%)")
    // Center on the plot. Tall tooltips can use the rest of the chart body,
    // but never the summary above it or space clipped by the panel.
    .replace(
      "i(Zp({chart:a.getBoundingClientRect(),bounds:",
      `const plot=a.getBoundingClientRect(),body=a.closest(".qg-usage")?.getBoundingClientRect();
       if(body){l=Math.max(l,body.top);d=Math.min(d,body.bottom)}
       i(Zp({chart:plot,bounds:`,
    )
    .replace("g=p(s+(c-s-f)/2,s+8,", "g=p(t.top+(t.height-f)/2,s+8,")
    // Keep the inspected step in a separate row after the plot. The slider
    // still measures only the plot, even when details wrap or the user scrolls.
    .replace("function p_(t){let r=Vp(),i=r.active,", "function p_(t){let r=Vp(),")
    .replace(
      "l=(0,n.createMemo)(()=>_g(c(),t.snapshot.focusSessionId))",
      `i=(0,n.createMemo)(last=>{
        const count=c().length
        return count ? Math.min(r.active() ?? last ?? count-1,count-1) : void 0
      }),l=(0,n.createMemo)(()=>_g(c(),t.snapshot.focusSessionId))`,
    )
    .replace(/pe=Qp\(\(\)=>\{let e=i\(\);[^;]+?me=\(\)=>\{let e=pe\.position\(\);.*?\}\},he=/, "he=")
    .replace("o(e),pe.chartRef(e)", "o(e)")
    .replace(
      "t})(),(0,e.createComponent)(n.Show,{get when(){return de()},children:t=>(()=>{var r=a_()",
      "t})()]}})),d})(),(0,e.createComponent)(n.Show,{get when(){return de()},children:t=>(()=>{var r=a_()",
    )
    .replace(",I=pe.tooltipRef;return typeof I==`function`?(0,e.use)(I,r):pe.tooltipRef=r,", ";return ")
    .replace("(0,e.effect)(t=>(0,e.style)(r,me(),t)),r})()})]}})),d})()", "r})()})")
    .replace('class="qg-tooltip qg-tooltip--session"', 'class="qg-step-details qg-tooltip--session" aria-live="off"')
    .replace(
      ".qg-tooltip--session{",
      `.qg-usage--session .qg-step-details{display:block;width:100%;min-width:0;max-width:none;box-sizing:border-box;
        background:var(--qg-surface-raised);border:1px solid var(--qg-border);border-radius:var(--qg-radius);
        font-size:var(--font-size-small);line-height:1.4;color:var(--qg-text-secondary)}
       .qg-step-details .qg-tooltip__group{row-gap:3px;column-gap:8px}
       .qg-step-details :is(.qg-tooltip__label,.qg-tooltip__note,.qg-tooltip__model){white-space:normal;overflow-wrap:anywhere}
       .qg-tooltip--session{`,
    )
    // SVG start/end anchors use physical plot coordinates. Keep them stable
    // in RTL. Reserve a full text line above the top tick, plus a second
    // line for the other title in narrow charts.
    .replace(".qg-chart svg{", ".qg-chart svg{direction:ltr;")
    .replace(
      "padding:e.padding},ref:e=>",
      "get padding(){return e.padding.top===12?{...e.padding,top:t()<500?42:26}:e.padding}},ref:e=>",
    )
    .replace("u=x().plot.left,d=x().plot.top-6", "u=v.width<500?4:x().plot.left,d=12")
    .replace("f=x().plot.right,m=x().plot.top-6", "f=v.width<500?v.width-4:x().plot.right,m=x().plot.top-14")
    .replace("d=u().plot.left,f=u().plot.top-6", "d=c.width<500?4:u().plot.left,f=12")
    .replace("r=u().plot.right,i=u().plot.top-6", "r=c.width<500?c.width-4:u().plot.right,i=u().plot.top-14")
    .replace("`Through ${e}`", ' quotaText("Through {{time}}",e)')
    .replace("()=>t.usage.bucketUnit,null", '()=>quotaCopy[t.usage.bucketUnit==="day"?"Day":"Hour"],null')
    .replace("(o,_,null),(0,e.insert)(l,", '(o,()=>quotaCopy[_()==="day"?"Day":"Hour"],null),(0,e.insert)(l,')
    .replace(
      ".qg-settings-page .qg-savebar{",
      ".qg-settings-page .qg-savebar{flex-wrap:wrap;flex-basis:auto;height:auto;min-height:72px;",
    )
    .replace(".qg-savebar__status{-webkit-line-clamp:2;", ".qg-savebar__status{overflow-wrap:anywhere;")
    .replace(
      ".qg-savebar>.qg-field__control{flex-wrap:nowrap;flex-shrink:0}",
      ".qg-savebar>.qg-field__control{flex-wrap:wrap;max-width:100%;margin-inline-start:auto}.qg-settings-page .qg-savebar__status{flex-basis:10rem}",
    )
    .replace(
      "F(t.snapshot.providers.enabledProviders.length,`enabled provider`)",
      'quotaCopy["Enabled providers: {{count}}"].replace("{{count}}",t.snapshot.providers.enabledProviders.length)',
    )
    // Auto-discovery can mark an empty first read stale even on a clean
    // profile. Keep Retry, but only describe old measurements if there are any.
    .replace(
      ":`Quota data may be stale — visibility and temporal status may be out of date.`",
      ":i.quota().providers.cards.length===0?`Quota data is unavailable.`:`Quota data may be stale — visibility and temporal status may be out of date.`",
    )
    .replace(new RegExp("`(" + pattern + ")`", "g"), (_, key) => ` quotaCopy[${JSON.stringify(key)}]`)
    .replace(
      /`(When a quota-limited session stops,[^`]+)\$\{K_\.join\(`, `\)\}\.`/,
      (_, prefix) =>
        `quotaCopy[${JSON.stringify(prefix + "{{providers}}.")}].replace("{{providers}}", () => K_.join(", "))`,
    )
    .replace('"24h":`24h`', '"24h":quotaCopy["24h"]')
    .replace(">Show <!> more nodes", ">Show more nodes prefix <!> more nodes")
    .replaceAll(/\(0,e\.template\)\(`(<[^`]*)`/g, (_, html) => {
      const text = html.replace(/>([^<]+)/g, (match, content) => {
        const key = content.trim()
        if (!Object.hasOwn(catalog.en, key)) return match
        return ">" + content.replace(key, () => "${quotaHTML(" + JSON.stringify(key) + ")}")
      })
      const attributes = text.replace(/(aria-label|title)=("[^"]+"|[\w-]+)/g, (match, attr, value) => {
        const key = value.replaceAll('"', "")
        return Object.hasOwn(catalog.en, key) ? `${attr}="\${quotaHTML(${JSON.stringify(key)})}"` : match
      })
      return "(0,e.template)(`" + attributes + "`"
    })
    .replace("`Usage by ${pd(e)}`", ' quotaCopy[e==="model"?"Usage by model":"Usage by provider"]')
    .replaceAll("`Cache ${e}", "`${quotaCopy.Cache} ${e}")
    .replace("`Cache · Loading…`", '`${quotaCopy.Cache} · ${quotaCopy["Loading…"]}`')
    .replaceAll("short:`unknown`", "short:quotaCopy.Unknown")
    .replaceAll("`Expired ~${r} ago`", 'quotaText("Expired ~{{time}} ago",r)')
    .replace(
      "`TTL expired about ${sa(n)} ago, estimated`",
      'quotaText("TTL expired about {{time}} ago, estimated",quotaTime(sa(n)))',
    )
    .replace("`TTL about ${sa(e-t)}, estimated`", 'quotaText("TTL about {{time}}, estimated",quotaTime(sa(e-t)))')
    .replace("` · Warming`", "` · ${quotaCopy.Warming}`")
    .replace(
      "`, refreshed by OpenCode warming (inferred)`",
      '`, ${quotaCopy["refreshed by OpenCode warming (inferred)"]}`',
    )
    .replace("last completed call ${f}", '${quotaText("last completed call {{time}}",f)}')
    .replace("OpenCode warming ${_} (inferred)", '${quotaText("OpenCode warming {{time}} (inferred)",_)}')
    .replace("`Estimated expiry ${b}`", 'quotaText("Estimated expiry {{time}}",b)')
    .replace("`Basis · ${S}", "`${quotaCopy.Basis} · ${S}")
    .replace("`Cache details for ${u()}`", 'quotaText("Cache details for {{name}}",u())')
    .replace("`Agent: ${d()}. `", '`${quotaText("Agent: {{name}}",d())}. `')
    .replace("`Model: ${f()}. `", '`${quotaText("Model: {{name}}",f())}. `')
    .replace("`Running. `", "`${quotaCopy.Running}. `")
    .replace("`Cache observation unknown. `", '`${quotaCopy["Cache observation unknown"]}. `')
    .replace("`Open ${u()} in dashboard`", 'quotaText("Open {{name}} in dashboard",u())')
    .replace(
      "`Version ${_s.version} · Build ${_s.build} · Contract 2`",
      "`${quotaCopy.Version} ${_s.version} · ${quotaCopy.Build} ${_s.build} · ${quotaCopy.Contract} 2`",
    )
    .replace(
      "`Open settings file: ${t.snapshot.pathLabel}`",
      '`${quotaCopy["Open settings file"]}: ${t.snapshot.pathLabel}`',
    )
    .replaceAll(
      " moved to position ${e.indexOf(n)+1} of ${e.length}.",
      ' · ${quotaCopy["Moved to position"]}: ${e.indexOf(n)+1}/${e.length}.',
    )
    .replace(
      "`${s()} manual ${s()===1?`choice`:`choices`}; the rest follow discovered accounts.`",
      '`${quotaCopy["Manual selections"]}: ${s()}. ${quotaCopy["Defaults follow discovered accounts."]}`',
    )
    .replace("`Sort ${t.label}`", "`${quotaCopy.Sort}: ${t.label}`")
    .replace("`Loading ${t.entity}`", "`${quotaCopy.Loading}: ${t.entity}`")
    .replace("`${t.title} buckets`", "`${t.title} · ${quotaCopy.Bucket}`")
    .replace("`API-equivalent total ${Nd(t)}`", '`${quotaBucketCost(_())} ${Nd(t)}`')
    .replace(
      "d=m.tooltipRef;return typeof d==`function`?(0,e.use)(d,i):m.tooltipRef=i,(0,e.insert)(o,()=>A(t().startMs",
      "d=m.tooltipRef;return (0,n.createEffect)(()=>l.firstChild.textContent=quotaBucketCost(_())),typeof d==`function`?(0,e.use)(d,i):m.tooltipRef=i,(0,e.insert)(o,()=>A(t().startMs",
    )
    .replace("`${_(a.share*100)} of estimate`", '`${quotaCopy["Share of estimate"]}: ${_(a.share*100)}`')
    .replaceAll(
      /\$\{((?:Math\.round|f)\(e\.\w+Tokens\))\} (unknown|unpriced) tokens are excluded(?: from the estimate)?\./g,
      '${quotaCopy["Excluded from estimate: $2 tokens"]}: ${$1}.',
    )
    .replace("`No ${n} id was recorded.`", '`${quotaCopy[n==="model"?"Model":"Provider"]} ID: ${quotaCopy.Unknown}`')
    .replace("`The recorded ${n} id is empty.`", '`${quotaCopy[n==="model"?"Model":"Provider"]} ID: —`')
    .replace("`Updated ${Kf(t-n,!1)} ago`", "`${quotaCopy.Updated}: ${quotaAge(t-n)}`")
    .replaceAll(/(\$\{[fd]\([\w.]+\)\}) tokens\b/g, "$1 ${quotaCopy.tokens}")
    .replaceAll("`Step ${e+1}`", "`${quotaCopy.Step} ${e+1}`")
    .replace("`step ${e}`", "`${quotaCopy.Step} ${e}`")
    .replace("`Context ${f(n)}`", "`${quotaCopy.Context} ${f(n)}`")
    .replace("`Input ${L()}`", "`${quotaCopy.Input} ${L()}`")
    .replace(
      "`${w()}. Stacked token usage with a cache hit rate on the right axis.`",
      '`${w()}: ${quotaCopy["TOKEN USAGE"]} · ${quotaCopy["CACHE HIT RATE"]}`',
    )
    .replace(
      "`${t.title}. Stacked token usage by ${i()}, with API-equivalent cost on the right axis.`",
      '`${t.title}: ${quotaCopy["TOKEN USAGE"]} · ${quotaCopy["API-EQUIVALENT ($)"]}`',
    )
    .replaceAll("`Highlight ${", "`${quotaCopy.Highlight} ${")
    .replace("`Inspect ${te(n())}`", "`${quotaCopy.Inspect} ${te(n())}`")
    .replaceAll("`total ${f(", "`${quotaCopy.Total} ${f(")
    .replace("}: total ${f(e.tokens.total)}", "}: ${quotaCopy.Total} ${f(e.tokens.total)}")
    .replace(", cache rate ${F(r)}", ', ${quotaCopy["Cache rate"]} ${F(r)}')
    .replace(", API-equivalent ${Nd(a)}", ', ${quotaCopy["API-equivalent"]} ${Nd(a)}')
    .replace("`Unknown ${n}`", '`${quotaCopy[n==="model"?"Model":"Provider"]}: ${quotaCopy.Unknown}`')
    .replace("`Empty ${n} ID`", '`${quotaCopy[n==="model"?"Model":"Provider"]} ID: —`')
    .replace("`Expires ${b(e.expiresAtMs,t)}`", "`${quotaCopy.Expires}: ${b(e.expiresAtMs,t)}`")
    .replace("`In ${t}`", "quotaTime(t)")
    .replace("`Expires in ${e}`", '`${quotaCopy["Expires in"]} ${quotaTime(e)}`')
    .replace("`Reset ${t+1} of ${n}`", "`${quotaCopy.Resets}: ${t+1}/${n}`")
    .replace("` Partial estimate`", '` ${quotaCopy["Partial estimate"]}`')
    .replace("e.booleanValue?`yes`:`no`", "e.booleanValue?quotaCopy.Yes:quotaCopy.No")
    .replace("return e.value??`—`", "return e.value===`Unlimited`?quotaCopy.Unlimited:e.value??`—`")
    .replace(
      "`${t.label} quota ${t.displayMode}`",
      "`${t.label} · ${quotaCopy.Quota} ${quotaCopy[t.displayMode]??t.displayMode}`",
    )
    .replace("`${e.label}: ${t.length} available", "`${quotaWindow(e.label)}: ${t.length} ${quotaCopy.available}")
    .replace("`${e.label}: ${qd(e,t.preferences)}", "`${quotaWindow(e.label)}: ${qd(e,t.preferences)}")
    .replace(
      "e.severity===`critical`?`critical`:`warning`",
      "e.severity===`critical`?quotaCopy.critical:quotaCopy.warning",
    )
    .replace("`Retry (${r()})`", "`${quotaCopy.Retry} (${r()})`")
    .replace("`${n} ${t.percentMode}`", "`${n} ${quotaCopy[t.percentMode]}`")
    .replace("${n.percentMode}", "${quotaCopy[n.percentMode]}")
    .replace("function Zd(e,t){", "function Zd(e,t){t=t.replace(/ \\(active\\)$/,()=>` (${quotaCopy.active})`);")
    // Keep the dashboard's row order and visibility. Only percentages draw
    // rings and progress bars; reset cards and balances are separate values.
    .replace(
      ".filter(e=>e.kind===`percent`&&Vx(Jd(e,n)))}function qx",
      ".filter(row=>row.kind===`percent`?Vx(Jd(row,n)):row.bankedResets?Pf(row.bankedResets).length>0:If(row)&&!zf(row,e))}function qx",
    )
    .replace(
      "function Jx(e,t){",
      `function Jx(e,t){
        if(e.kind!=="percent"){
          const resets=Pf(e.bankedResets)
          const valueText=resets.length ? resets.length.toLocaleString(quotaIntl)+" "+quotaCopy.available+" · "+jf(resets) : qd(e,t)
          return {rowId:e.rowId,label:quotaWindow(e.label),valueText}
        }`,
    )
    .replace(
      "(0,e.insert)(i,(0,e.createComponent)(Df,{get label(){return r.label}",
      "r.percent!==undefined&&(0,e.insert)(i,(0,e.createComponent)(Df,{get label(){return r.label}",
    )
    .replace(".qg-slot-preview__value{", ".qg-slot-preview__row-meta .qg-slot-preview__value{white-space:normal;overflow-wrap:anywhere}.qg-slot-preview__value{")
    .replace("()=>t.row.label,", "()=>quotaWindow(t.row.label),")
    .replace("label:e.label,percent:Hx(Jd(e,t)", "label:quotaWindow(e.label),percent:Hx(Jd(e,t)")
    .replace("label:e.row.label,percent:Hx", "label:quotaWindow(e.row.label),percent:Hx")
    .replace("()=>r.countdown,null", "()=>quotaTime(r.countdown),null")
    .replace("countdown:e.countdown}", "countdown:quotaTime(e.countdown)}")
    .replace(" · Resets in ${e.countdown}", ' · ${quotaCopy["Resets in"]} ${quotaTime(e.countdown)}')
    .replace("function C(e){if(e===void 0||!Number.isFinite(e)||e<0)return`-`;if(e<1e3)",
      "function C(e){return quotaTime(quotaElapsed(e))}function quotaElapsed(e){if(e===void 0||!Number.isFinite(e)||e<0)return`-`;if(e<1e3)")
    .replaceAll("`en-GB`", '(quotaLocale==="en"?"en-GB":quotaIntl)')
    .replace("Math.round(e).toLocaleString(`en-US`)", "Math.round(e).toLocaleString(quotaIntl)")

  // The host tracks ctx.t and removes registrations with their Solid owner.
  // Recreate static templates only on a language switch, never on a data refresh.
  if (!code.includes("e=quotaNotice(e)")) throw new Error("Quota GUI notification dispatcher is missing")
  if (!code.includes("subscriptionAction?.") || !code.includes("r.append(t.strategy)"))
    throw new Error("Quota GUI preview action is missing")
  if (
    ![
      "[ring,setRing]",
      "height:Math.max(a.height,n.scrollHeight)",
      "i(Zp({chart:plot,bounds:",
      "g=p(t.top+(t.height-f)/2,s+8,",
      "r.active() ?? last ?? count-1",
      "d})(),(0,e.createComponent)(n.Show,{get when(){return de()},children:t=>(()=>{var r=a_()",
      "l.firstChild.textContent=quotaBucketCost(_())",
      "return quotaTime(quotaElapsed(e))",
      "top:t()<500?42:26",
      "m=x().plot.top-14",
      "i=u().plot.top-14",
      ".qg-slot-preview-layer .qg-slot-preview+div",
      "{setRing,indicator:r.input.quotaIndicator",
      "if(t.indicator)return t.indicator(",
      "t.setRing(r.cardId)",
      "t.setRing(void 0)",
      "LS,{ring,",
      "FS,{ring:t.ring",
      "a.dataset.ring",
      "row.bankedResets?Pf(row.bankedResets)",
      "const resets=Pf(e.bankedResets)",
      "r.percent!==undefined&&(0,e.insert)(i,",
    ].every((key) => code.includes(key))
  )
    throw new Error("Quota GUI indicator binding is missing")
  const tags = Object.fromEntries(locales.map((locale) => [locale, { quotaLocale: locale }]))
  const output = `
const solid = require("solid-js")
const copies = ${JSON.stringify(catalog)}
exports.default = {
  i18n: ${JSON.stringify(tags)},
  setup(ctx) {
    const locale = solid.createMemo(() => ctx.t("quotaLocale"))
    solid.createComputed(() => {
      const current = locale()
      solid.untrack(() => quotaBundle(current).setup(ctx))
    })
  }
}
function quotaBundle(quotaLocale) {
  const exports = {}
  const quotaCopy = copies[quotaLocale] ?? copies.en
  const quotaText = (key, value) => quotaCopy[key].replace(/{{(?:time|name)}}/, () => value)
  const quotaIntl = quotaLocale === "zht" ? "zh-Hant" : quotaLocale === "en" ? "en-US" : quotaLocale
  function quotaRing(card, cards, account) {
    const position = cards.findIndex(item => item.cardId === card.cardId) + 1
    const title = quotaCopy["Indicator {{number}}"].replace("{{number}}", position.toLocaleString(quotaIntl))
    return account ? title + " · " + account : title
  }
  const quotaHTML = key => quotaCopy[key].replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;")
  const windows = new Set(["Hourly","Daily","Weekly","Monthly","Yearly","Session","Resets","Credits","Requests","Tokens","Input tokens","Output tokens","Monthly credits","Monthly quota","Additional usage","Code Review","Remaining credits","Balance","Total balance","Granted balance","Topped-up balance","Availability","Cash balance","Gift balance","Monthly budget","Monthly spend","Auto-reload","Purchased"])
  const quotaWindow = label => windows.has(label) ? quotaCopy[label] : label === "5h" ? quotaTime(label) : label
  function quotaNotice(event) {
    if (quotaLocale === "en") return event
    const key = {low:"Low quota", exhausted:"Quota exhausted", reset:"Quota reset", "provider-error":"Quota is unavailable"}[event.kind]
    const provider = event.title.replace(/ quota (low|exhausted|reset|error)$/, "")
    const title = provider === "Provider" ? quotaCopy[key] : provider + " · " + quotaCopy[key]
    const text = event.description?.replace(/^Account: /, "")
    if (!text) return {...event, title}
    if (event.kind === "provider-error")
      return {...event, title, description:text.replace(/(: )?provider API error\\.$/, "$1" + quotaCopy["Quota data is unavailable."])}
    const match = /^(?:(.+): )?([^:]+): (?:quota reset; )?(\\d+)% (used|remaining)\\. (?:Resets in (.+)|Reset timing unavailable)\\.$/.exec(text)
    if (!match) return {...event, title}
    const [,account,row,count,mode,delay] = match
    const percent = new Intl.NumberFormat(quotaIntl,{style:"percent"}).format(Number(count)/100)
    const window = row === "Quota" ? quotaCopy.Quota : quotaWindow(row)
    const reset = delay ? quotaCopy["Resets in"] + " " + quotaTime(delay) : quotaCopy["Reset timing unavailable"]
    return {...event, title, description:[account, window, percent + " " + quotaCopy[mode], reset].filter(Boolean).join(" · ")}
  }
  const quotaBucketCost = unit => quotaCopy[unit==="day"?"Daily API estimate":"Hourly API estimate"]
  const units = {d:"day",h:"hour",m:"minute",s:"second",ms:"millisecond"}
  const formats = {}
  const relative = new Intl.RelativeTimeFormat(quotaIntl, {style:"short"})
  function quotaAge(ms) {
    const seconds = Math.floor(ms / 1000)
    if (seconds < 60) return relative.format(-seconds, "second")
    if (seconds < 3600) return relative.format(-Math.floor(seconds / 60), "minute")
    return relative.format(-Math.floor(seconds / 3600), "hour")
  }
  function quotaTime(value) {
    if (quotaLocale === "en") return value
    return value.replace(/(\\d+(?:\\.\\d+)?)\\s*(ms|[dhms])\\b/g, (_, count, unit) => {
      formats[unit] ??= new Intl.NumberFormat(quotaIntl, {style:"unit",unit:units[unit],unitDisplay:"short"})
      return formats[unit].format(Number(count))
    })
  }
  ${code}
  return exports.default
}`
  new Script(output, { filename: file })
  await writeFile(file, output)
}
