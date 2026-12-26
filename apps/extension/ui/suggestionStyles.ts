// Adopted only by the checkout's closed shadow root.
export const suggestionStyles = `
  * { box-sizing:border-box }
  section {
    --ink:#f6f8f8; --muted:#b3bdbf; --accent:#c4fa88; --warning:#ffd28e;
    --panel:#151819; --edge:#363d40; --hover:#1e2325;
    display:flex; flex-direction:column; width:min(376px, calc(100vw - 32px));
    max-height:calc(100dvh - 32px); overflow:auto; overscroll-behavior:contain;
    background:var(--panel); border:1px solid var(--edge); border-radius:16px;
    box-shadow:0 10px 30px #0a101624, 0 2px 6px #0a101612;
    color:var(--ink); color-scheme:dark; font:14px/1.4 system-ui,sans-serif;
    font-variant-numeric:tabular-nums; direction:ltr; text-align:left; overflow-wrap:anywhere;
  }
  section.light {
    --ink:#171b1e; --muted:#566066; --accent:#376516; --warning:#905100;
    --panel:#fff; --edge:#dce2e0; --hover:#f4f7f5; color-scheme:light;
  }
  header { display:flex; align-items:flex-start; position:relative; flex:none }
  button {
    background:none; color:inherit; border:0; padding:0; cursor:pointer;
    font:inherit; text-align:left; min-width:0;
  }
  button:focus-visible { outline:2px solid var(--accent); outline-offset:-4px; border-radius:12px }
  .toggle {
    display:flex; align-items:center; gap:13px; width:100%; padding:15px 38px 15px 15px;
  }
  .toggle:hover { background:var(--hover) }
  .close {
    position:absolute; right:3px; top:3px; width:32px; height:32px; color:var(--muted);
    font:20px/1 system-ui,sans-serif; text-align:center; border-radius:10px;
  }
  .close:hover { color:var(--ink); background:var(--edge) }
  .art {
    display:block; width:64px; height:40px; border-radius:5px; flex:none; overflow:hidden;
    background:linear-gradient(130deg,#154077,#354064 60%,#151928);
    box-shadow:0 0 0 1px #8883,0 1px 3px #0002;
  }
  canvas { display:block; width:100%; height:100% }
  .fallback {
    display:grid; height:100%; place-items:center; color:white; letter-spacing:1px;
    font-weight:650; background:linear-gradient(25deg,transparent 38%,#ffffff22 39%,transparent 80%);
  }
  strong { display:block; font-size:15px; font-weight:650; letter-spacing:-.28px; line-height:1.25 }
  .value { display:flex; align-items:center; gap:6px; flex-wrap:wrap; row-gap:0; margin-top:4px }
  .reward {
    display:inline-flex; align-items:center; gap:5px;
    color:var(--accent); font-weight:650; font-size:13px;
  }
  .reward svg { width:14px; height:14px; flex:none; fill:currentColor }
  .secondary { color:var(--muted); font-size:13px }
  .secondary::before { content:'·'; margin-right:6px }
  .chevron {
    display:inline-block; width:6px; height:6px; margin:-3px 0 0 3px; color:var(--muted);
    border-right:1.5px solid; border-bottom:1.5px solid; transform:rotate(45deg);
  }
  [aria-expanded=true] .chevron { transform:rotate(225deg); margin-top:3px }
  .warning { display:block; margin-top:3px; color:var(--warning); font-size:12px }
  #details {
    overflow:auto; overscroll-behavior:contain; border-top:1px solid var(--edge);
    min-height:0; padding:13px 16px 15px; font-size:13px;
  }
  h3 { font-size:13px; font-weight:650; margin:0 0 5px }
  p { margin:3px 0; color:var(--muted) }
  .alternative { display:flex; gap:12px; justify-content:space-between; margin-top:6px }
  .alternative b { flex:none; font-weight:600 }
  .notes, .compare { border-top:1px solid var(--edge); padding-top:10px; margin-top:11px }
  .notes p { font-size:12px; margin:0 0 4px }
  @media (max-width:380px) {
    .art { width:51px; height:32px }
    .toggle { padding-left:12px; gap:10px; padding-right:33px }
    strong { font-size:14px }
  }
`
