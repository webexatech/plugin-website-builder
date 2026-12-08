/** Base styles shared by every site page. Blocks add their own CSS through `BlockDefinition.css`. */
export const BASE_CSS = `
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0}
.wb-site{font-family:var(--wb-font-body);font-size:var(--wb-base);line-height:1.6;color:var(--wb-text);background:var(--wb-bg);min-height:100vh;display:flex;flex-direction:column}
.wb-site main{flex:1}
.wb-site img,.wb-site video,.wb-site iframe{max-width:100%}
.wb-site img{height:auto;display:block}
.wb-site h1,.wb-site h2,.wb-site h3,.wb-site h4,.wb-site h5,.wb-site h6{font-family:var(--wb-font-heading);line-height:1.2;margin:0 0 .5em;color:inherit;font-weight:700;letter-spacing:-.01em}
.wb-site h1{font-size:clamp(2.1rem,4.2vw,3.4rem)}
.wb-site h2{font-size:clamp(1.7rem,3vw,2.4rem)}
.wb-site h3{font-size:1.35rem}
.wb-site h4{font-size:1.15rem}
.wb-site p{margin:0 0 1em}
:where(.wb-site) a:not(.wb-btn){color:var(--wb-primary)}
.wb-site :focus-visible{outline:3px solid var(--wb-primary);outline-offset:2px}
.wb-container{width:100%;max-width:var(--wb-container);margin:0 auto;padding:0 24px}
.wb-container .wb-container{padding:0}
.wb-skip{position:absolute;left:-9999px;top:0;background:var(--wb-bg);color:var(--wb-text);padding:8px 12px;z-index:100}
.wb-skip:focus{left:8px;top:8px}
.wb-visually-hidden{position:absolute!important;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.wb-muted{color:var(--wb-muted)}
.wb-tone-default{background:var(--wb-bg);color:var(--wb-text)}
.wb-tone-surface{background:var(--wb-surface);color:var(--wb-text)}
.wb-tone-primary{background:var(--wb-primary);color:var(--wb-on-primary)}
.wb-tone-dark{background:var(--wb-dark);color:var(--wb-on-dark)}
.wb-tone-primary .wb-muted,.wb-tone-dark .wb-muted{color:inherit;opacity:.8}
.wb-tone-primary a:not(.wb-btn),.wb-tone-dark a:not(.wb-btn){color:inherit}
.wb-pad-none{padding:0}
.wb-pad-sm{padding:32px 0}
.wb-pad-md{padding:56px 0}
.wb-pad-lg{padding:88px 0}
.wb-pad-xl{padding:128px 0}
@media (max-width:700px){.wb-pad-lg{padding:64px 0}.wb-pad-xl{padding:88px 0}}
.wb-align-center{text-align:center}
.wb-align-right{text-align:right}
.wb-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:12px 22px;border-radius:var(--wb-radius);font-weight:600;font-size:1rem;line-height:1.2;text-decoration:none;border:2px solid transparent;cursor:pointer;font-family:inherit;transition:filter .15s,background .15s}
.wb-btn:hover{filter:brightness(.94)}
.wb-btn-primary{background:var(--wb-primary);color:var(--wb-on-primary)}
.wb-btn-secondary{background:var(--wb-secondary);color:#fff}
.wb-btn-outline{border-color:currentColor;color:inherit;background:transparent}
.wb-btn-ghost{background:transparent;color:inherit;text-decoration:underline}
.wb-tone-primary .wb-btn-primary{background:var(--wb-on-primary);color:var(--wb-primary)}
.wb-btn-row{display:flex;flex-wrap:wrap;gap:12px}
.wb-align-center .wb-btn-row,.wb-btn-row.wb-align-center{justify-content:center}
.wb-card{background:var(--wb-bg);color:var(--wb-text);border:1px solid var(--wb-border);border-radius:var(--wb-radius);padding:24px}
.wb-eyebrow{display:inline-block;font-size:.8rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--wb-primary);margin-bottom:12px}
.wb-tone-primary .wb-eyebrow,.wb-tone-dark .wb-eyebrow{color:inherit;opacity:.85}
.wb-section-head{max-width:720px;margin:0 auto 40px}
.wb-section-head.wb-align-left{margin-left:0}
.wb-grid{display:grid;gap:24px}
.wb-cols-1{grid-template-columns:1fr}
.wb-cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}
.wb-cols-3{grid-template-columns:repeat(3,minmax(0,1fr))}
.wb-cols-4{grid-template-columns:repeat(4,minmax(0,1fr))}
@media (max-width:960px){.wb-cols-3,.wb-cols-4{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:640px){.wb-cols-2,.wb-cols-3,.wb-cols-4{grid-template-columns:1fr}}
.wb-missing{padding:16px;border:1px dashed #d97706;color:#92400e;background:#fffbeb;font:14px/1.4 system-ui,sans-serif}
.wb-empty{padding:24px;border:1px dashed var(--wb-border);border-radius:var(--wb-radius);color:var(--wb-muted);text-align:center;font-size:.95rem}
.wb-prose>:last-child{margin-bottom:0}
.wb-prose ul,.wb-prose ol{padding-left:1.4em;margin:0 0 1em}
.wb-prose blockquote{margin:0 0 1em;padding-left:1em;border-left:4px solid var(--wb-border);color:var(--wb-muted)}
.wb-prose pre{background:var(--wb-surface);padding:12px 16px;border-radius:var(--wb-radius);overflow:auto}
.wb-prose hr{border:0;border-top:1px solid var(--wb-border);margin:2em 0}
`;
