/**
 * Light "white paper" theme for 知识库.
 * Appended after the base STYLES so the chrome, dialogs and graph all stay
 * white / warm-neutral while the reading surfaces keep their editorial feel.
 */
export const LIGHT_THEME = `
/* ---- variables & page chrome ---- */
.kb-root{--kb-night:#FFFFFF;--kb-night-2:#FBFAF7;--kb-night-3:#F3F1EC;--kb-line:rgba(30,28,24,.10);--kb-line-strong:rgba(30,28,24,.18);--kb-ivory:#24231F;--kb-mute:#77736B;--kb-dim:#99938A;--kb-gold:#9A7239;--kb-gold-2:#B58C53;--kb-gold-ink:#FFFFFF;--kb-rust:#8A5A33;background:#F5F3EE;color:#24231F}
.kb-root ::-webkit-scrollbar-thumb{background:rgba(80,72,60,.18);border:2px solid transparent;background-clip:padding-box}
.kb-root ::-webkit-scrollbar-thumb:hover{background:rgba(80,72,60,.32);border:2px solid transparent;background-clip:padding-box}
.kb-shell{background:#FFFFFF}
.kb-header{background:#FFFFFF;border-bottom:1px solid #EAE6DE;box-shadow:none}
.kb-brand{border-radius:999px}
.kb-brand-mark{background:#1F1E1B;color:#F5E9D4;box-shadow:none;border-radius:999px}
.kb-brand-name{color:#1F1E1B}
.kb-rootpill{color:#5F5A52;background:#F8F6F1;border-color:#E8E3DB;border-radius:999px;max-width:240px}
.kb-rootpill:hover{border-color:#CABFAE;color:#1F1E1B;background:#FFFFFF}
.kb-rootdot{background:#4F926B}
.kb-rootpill.is-demo .kb-rootdot{background:#AE8445}
.kb-rootpill.is-readonly .kb-rootdot{background:#B76B55}
.kb-seg{background:#F5F3EE;border-color:#E8E3DB;border-radius:999px;padding:3px}
.kb-seg button{color:#716C63;border-radius:999px;padding:0 14px}
.kb-seg button:hover{color:#1F1E1B}
.kb-seg button.is-on{background:#1F1E1B;color:#FFFFFF;box-shadow:none}
.kb-seg button.is-on svg{color:#F0D3A2}
.kb-searchbtn{border:1px solid #E7E2D9;background:#F8F6F1;color:#77726A;border-radius:999px;padding:0 11px 0 14px}
.kb-searchbtn:hover{border-color:#CFC7BA;background:#FFFFFF;color:#1F1E1B}
.kb-searchbtn kbd{color:#777168;background:#FFFFFF;border-color:#E1DCD2;border-radius:7px}
.kb-headbtn{border-radius:999px}
.kb-library-banner{flex:0 0 auto;display:flex;align-items:center;gap:11px;padding:9px 18px;border-bottom:1px solid #EADCC4;background:#FBF6EC;color:#6B5739;font-size:12px;line-height:1.6}
.kb-library-banner-ico{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9px;background:#F4E8D4;color:#8B682F;flex-shrink:0}
.kb-library-banner-text{display:flex;align-items:baseline;flex-wrap:wrap;gap:3px 10px;flex:1;min-width:0}
.kb-library-banner-text b{font-size:12.5px;font-weight:600;color:#3F3221;white-space:nowrap}
.kb-library-banner-text span{color:#786443}
.kb-library-banner-btn{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 12px;border-radius:999px;border:1px solid #CDB792;background:#FFFFFF;color:#5A4526;font-size:11.5px;font-weight:600;white-space:nowrap;flex-shrink:0;transition:border-color .14s,background-color .14s}
.kb-library-banner-btn:hover:not(:disabled){border-color:#AE8D58;background:#FFFCF6}
.kb-library-banner-btn:disabled{opacity:.55;cursor:default}
.kb-library-banner-btn:focus-visible{outline:2px solid #B38F5D;outline-offset:2px}
 .kb-root .kb-headbtn-stats,.kb-root .kb-headbtn-new,.kb-root .kb-headbtn-drafts{border:1px solid #E4DED5;color:#37342E;background:#FFFFFF;box-shadow:none;font-weight:600;filter:none}
.kb-root .kb-headbtn-new{padding:0 15px 0 12px;gap:7px}
.kb-root .kb-headbtn-stats{padding:0 14px 0 11px;gap:6px;font-weight:500}
 .kb-root .kb-headbtn-drafts{padding:0 14px 0 11px;gap:6px;font-weight:500}
.kb-root .kb-headbtn-stats svg{color:#7C7365}
 .kb-root .kb-headbtn-drafts svg{color:#7C7365}
.kb-root .kb-headbtn-new svg{color:#9A7239}
 .kb-root .kb-headbtn-stats:hover,.kb-root .kb-headbtn-new:hover,.kb-root .kb-headbtn-drafts:hover{color:#1F1E1B;border-color:#CFC8BB;background:#F7F4EF;filter:none}
.kb-root .kb-headbtn-stats.is-active,.kb-root .kb-headbtn-stats.is-active:hover{background:#1F1E1B;border-color:#1F1E1B;color:#FFFFFF}
.kb-root .kb-headbtn-stats.is-active svg{color:#F0D3A2}
 .kb-root .kb-headbtn-drafts.has-drafts{border-color:#D8C39F;color:#6B4D21;background:#FCF8F0}
 .kb-root .kb-headbtn-drafts.has-drafts svg{color:#9A7239}
 .kb-root .kb-headbtn-drafts.has-drafts:hover{background:#F7EFE2;border-color:#C9B28C;color:#573C15}
 .kb-root .kb-headbtn-drafts.is-active,.kb-root .kb-headbtn-drafts.is-active:hover{background:#1F1E1B;border-color:#1F1E1B;color:#FFFFFF}
 .kb-root .kb-headbtn-drafts.is-active svg{color:#F0D3A2}
.kb-root .kb-headbtn-ico{border:1px solid #E4DED5;color:#4E4A43;background:#FFFFFF}
.kb-root .kb-headbtn-ico:hover{color:#1F1E1B;border-color:#CFC8BB;background:#F7F4EF}
.kb-nav{background:#FBFAF7;border-right-color:#E9E5DD}
.kb-nav-tabs{border-radius:999px;background:#F2EFE9;border-color:#E8E3DB}
.kb-nav-tabs > button[role=tab]{border-radius:999px;color:#767168}
.kb-nav-tabs > button[role=tab]:hover{color:#1F1E1B}
.kb-nav-tabs > button[role=tab].is-on{background:#FFFFFF;color:#1F1E1B;box-shadow:0 1px 3px rgba(35,30,20,.10)}
.kb-nav-tabs > button[role=tab].is-on svg{color:#9A7239}
.kb-tree-row{color:#4D4942;border-radius:9px}
.kb-tree-row:hover{background:#F2EFE9;color:#1D1C19}
.kb-tree-dir{color:#666158}
.kb-tree-caret{color:#A19B90}
.kb-tree-dir.is-open > .kb-tree-caret{color:#5F5A52}
.kb-tree-folder{color:#8D7450}
.kb-tree-count{color:#A7A197}
.kb-tree-file.is-active{background:#F3EDE2;color:#1D1C19;box-shadow:inset 2px 0 0 #9A7239}
.kb-tree-file.is-active:hover{background:#EDE5D7}
.kb-nav-empty{color:#8A847A}
.kb-nav-empty-title{color:#4C4841}
.kb-tagrow{color:#4F4B44;border-radius:9px}
.kb-tagrow:hover{background:#F2EFE9;color:#1F1E1B}
.kb-tagrow i{color:#9A7239}
.kb-tagrow em{color:#8E877C;background:#F0ECE4}
.kb-nav-foot{border-top-color:#ECE8E0;background:transparent}
.kb-nav-stat{color:#8B857A}
.kb-nav-stat b{color:#3D3933}
.kb-nav-mode{color:#908A80}
.kb-mode-dot{background:#4F926B}
.kb-mode-dot.is-ro{background:#B76B55}
/* ---- document chrome ---- */
.kb-docbar{background:#FFFFFF;border-bottom-color:#E9E5DD;color:#1F1E1B}
.kb-doc-id h2{color:#1F1E1B}
.kb-crumb{color:#918B81}
.kb-crumb span:last-child{color:#5F5A52}
.kb-docbtn{border-color:#E2DCD3;background:#FFFFFF;color:#4B463F;border-radius:999px;padding:0 13px}
.kb-docbtn:hover:not(:disabled){background:#F6F3ED;border-color:#CEC7BA;color:#1F1E1B}
.kb-docbtn-gold{background:#1F1E1B;border-color:#1F1E1B;color:#FFFFFF;font-weight:600}
.kb-docbtn-gold:hover:not(:disabled){background:#34322D;border-color:#34322D;color:#FFFFFF}
.kb-docbtn.kb-icon-only{width:32px;padding:0}
.kb-docbtn.kb-icon-only.is-on{background:#F1EDE5;border-color:#D7D0C4;color:#1F1E1B}
.kb-docbody{background:radial-gradient(1100px 380px at 50% 0,#FFFFFF 0%,rgba(255,255,255,0) 68%),linear-gradient(180deg,#FDFCF9 0%,#FFFDF9 32%,#FFFDF9 100%)}
.kb-main{background:#FFFDF9}
.kb-main > .kb-statebox{background:radial-gradient(900px 360px at 50% 0,#FFFFFF 0%,rgba(255,255,255,0) 70%),#FFFDF9}
.kb-editorwrap{background:#F8F5EF}
.kb-editbar{background:#F3EFE8;border-bottom-color:#E5DFD5;color:#6C665C}
.kb-editor{background:#FFFDF9;color:#292823}
.kb-editor-pane{flex:1;min-height:0;display:flex;background:#FFFDF9;overflow:hidden}
.kb-editor-gutter{flex:0 0 54px;overflow:hidden;padding:26px 11px 60px 0;text-align:right;color:#B1AA9E;background:#FAF7F1;border-right:1px solid #EEE8DD;font-family:var(--kb-mono);font-size:13.5px;line-height:1.9;white-space:pre;user-select:none;box-sizing:border-box;min-height:0}
.kb-editor-pane .kb-editor{flex:1;min-width:0;min-height:0;background:transparent;padding:26px 30px 60px 18px;box-sizing:border-box}
.kb-btn{border-radius:999px}
.kb-btn-ink,.kb-btn-primary{background:#1F1E1B;color:#FFFFFF;box-shadow:none}
.kb-btn-ink:hover,.kb-btn-primary:hover{background:#34322D;color:#FFFFFF}
.kb-btn-outline{border-color:#D9D2C6;color:#38352F;background:#FFFFFF}
.kb-btn-outline:hover{background:#F8F5EF;border-color:#C6BDAE}
.kb-btn-gold{background:#1F1E1B;color:#FFFFFF;box-shadow:none}
.kb-btn-gold:hover{filter:none;background:#34322D;color:#FFFFFF}
.kb-btn-danger{background:#9C4637;color:#FFFFFF;border-color:#9C4637}
.kb-btn-danger:hover{background:#AE5343;color:#FFFFFF}
.kb-btn-quiet{color:#7B6B52}
.kb-btn-quiet:hover{background:rgba(154,114,57,.09)}
.kb-btn-sm{border-radius:999px}
.kb-linkbtn{border-radius:999px}
.kb-kicker{color:#9A7A4C}
.kb-kind{border-radius:999px;box-shadow:none;letter-spacing:.015em}
.kb-kind-sm{height:20px;min-width:31px;padding:0 7px;font-size:8.5px}
.kb-kind-md{height:24px;min-width:38px;padding:0 9px;font-size:9.5px}
.kb-kind-lg{height:38px;min-width:50px;padding:0 10px;border-radius:999px;font-size:11.5px}
/* ---- welcome & light surfaces ---- */
.kb-welcome{background:radial-gradient(880px 480px at 88% 0,rgba(190,158,108,.14),transparent 62%),linear-gradient(160deg,#FFFFFF 0%,#FCFAF6 58%,#F7F3EB 100%)}
.kb-welcome h1{color:#1E1D1A}
.kb-welcome h1 em{color:#9A7239}
.kb-welcome-lead{color:#5F594F}
.kb-demo-banner{border-color:#E7D8C0;background:rgba(250,245,236,.9);color:#655134}
.kb-demo-banner b{color:#3F3221}
.kb-demo-banner code{background:#FFFFFF;color:#654A29}
.kb-welcome-stats{border-top-color:#E2DBD0;border-bottom-color:#E2DBD0}
.kb-wstat b{color:#22211E}
.kb-wstat span{color:#8D8578}
.kb-welcome-foot{border-top-color:#DFD7CA;color:#938A7D}
.kb-recent-head{color:#887A66}
.kb-recent-list{border-top-color:#E2DACE}
.kb-recent-item{border-bottom-color:#EAE3D7;border-radius:10px}
.kb-recent-item:hover{background:#FFFFFF}
.kb-recent-main b{color:#282621}
.kb-recent-main span{color:#938B7E}
.kb-recent-time{color:#948B7D}
/* ---- markdown reading ---- */
.kb-markdown{color:#2C2A26}
.kb-markdown h1,.kb-markdown h2,.kb-markdown h3,.kb-markdown h4,.kb-markdown h5,.kb-markdown h6{color:#1F1E1B}
.kb-markdown h1{border-bottom-color:#E7DFD4}
.kb-markdown h1::after{background:linear-gradient(90deg,#C5A16B,rgba(197,161,107,0))}
.kb-markdown strong{color:#191815}
.kb-markdown a{color:#87582F;text-decoration-color:rgba(135,88,47,.35)}
.kb-markdown a:hover{color:#69401E;text-decoration-color:rgba(105,64,30,.65)}
.kb-markdown a.kb-wikilink{color:#765120;background:#F7EDDF;border-bottom-color:#E0CDB0}
.kb-markdown a.kb-wikilink:hover{background:#F2E3CE;color:#5F3D13;border-bottom-color:#CDB28C}
.kb-markdown a.kb-wikilink-ghost{color:#7C7060;background:transparent;border-bottom-color:#C9BCA8}
.kb-markdown a.kb-wikilink-ghost:hover{background:#F6F0E7;color:#5E5344}
.kb-markdown code{background:#F4EFE7;color:#7A4328;border-color:#E8DED0;border-radius:6px}
.kb-markdown th{background:#F4EFE7;color:#403A31;border-bottom-color:#E0D7C9}
.kb-markdown td{border-bottom-color:#EEE8DE}
.kb-markdown tbody tr:nth-child(even){background:#FBF9F5}
.kb-markdown blockquote{border-left-color:#CFA568;color:#575146;background:linear-gradient(90deg,#FAF2E6,rgba(250,242,230,.22))}
.kb-markdown .kb-codeblock{border-color:#E4DDD1;background:#FAF8F4;box-shadow:0 8px 22px rgba(50,42,28,.05)}
.kb-codebar{background:#F3EFE8;border-bottom-color:#E7E0D5;color:#756E64}
.kb-codelines{color:#928B80}
.kb-copy{border-color:#DBD4C8;color:#4B463E;border-radius:999px;padding:0 10px}
.kb-copy:hover{background:#FFFFFF}
.kb-copy.kb-copied{color:#347253;border-color:#B8D3C0}
.kb-markdown pre.kb-code,.kb-paper pre.kb-code{background:#FAF8F4;color:#2C2A26}
.hljs-comment,.hljs-quote{color:#918778;font-style:italic}
.hljs-keyword,.hljs-selector-tag,.hljs-built_in,.hljs-literal{color:#96502F}
.hljs-string,.hljs-attr,.hljs-template-tag,.hljs-regexp{color:#3F7354}
.hljs-number,.hljs-variable,.hljs-params,.hljs-symbol{color:#8A4F34}
.hljs-title,.hljs-section,.hljs-name{color:#365F85}
.hljs-type,.hljs-class .hljs-title,.hljs-attribute{color:#7B5D22}
.hljs-meta,.hljs-selector-id,.hljs-selector-class{color:#73517F}
.kb-mermaid{border-color:#E6DED3;background:linear-gradient(180deg,#FFFFFF,#FAF7F2)}
.kb-mermaid-loading{color:#938B80}
/* ---- pdf & image ---- */
.kb-pdfview{background:#F5F2EC;color:#34302A}
.kb-pdfbar{background:rgba(255,255,255,.95);border-bottom-color:#E6E0D6}
.kb-pdfinfo{color:#7D7569}
.kb-iconbtn{border-radius:999px}
.kb-root .kb-iconbtn.kb-iconbtn-dark{color:#49443D;border-color:#E0DAD0;background:#FFFFFF}
.kb-root .kb-iconbtn.kb-iconbtn-dark:hover:not(:disabled){background:#F5F1EA;color:#1F1E1B;border-color:#CEC6B9}
.kb-iconbtn-dark{color:#5C5548;border-color:#DDD6CB;background:#FFFFFF}
.kb-pdfreset{border-radius:999px;border-color:#DDD6CB;background:#FFFFFF;color:#514B43}
.kb-imageview{background:radial-gradient(circle at 50% 32%,#FFFFFF,transparent 65%),#F5F2EC}
.kb-imageframe{border-color:#E7E0D6;background:#FFFFFF;box-shadow:0 18px 46px rgba(48,36,14,.10)}
.kb-imagecaption{color:#8A8275}
/* ---- document info panel ---- */
.kb-info{background:#FBFAF7;border-left-color:#E9E5DD;color:#282621}
.kb-info-head h3{color:#1F1E1B}
.kb-info-desc{border-left-color:#C5A269;color:#625D54}
.kb-info-section{border-top-color:#ECE8E0}
.kb-info-label{color:#393630}
.kb-info-label em{color:#999287}
.kb-tag{border-radius:999px;background:#F7EFE2;color:#78531F;border-color:#E8D8C0}
.kb-tag-sm{font-size:10px;padding:4px 8px;background:#F6EEE1;color:#78531F;border-color:#E7D6BD}
.kb-tag-btn{transition:background .15s,color .15s,border-color .15s}
.kb-tag-btn:hover{background:#EFE2CF;color:#603E12;border-color:#DCC5A4}
.kb-tag-edit button{color:#8A7A63;border-radius:999px}
.kb-tag-edit button:hover{background:rgba(60,45,25,.08);color:#4A3520}
.kb-tag-empty{color:#8F897F}
.kb-taginput{border-color:#DED8CE;background:#FFFFFF;color:#282621;border-radius:999px;padding:0 13px}
.kb-taginput::placeholder{color:#A39D92}
.kb-taginput:focus{border-color:#B38F5D}
.kb-taghint{color:#938C81}
.kb-meta-list dt{color:#8B857B}
.kb-meta-list dd{color:#2F2C27}
.kb-info-empty{color:#8F897F}
.kb-infolink{color:#4B463F;border-radius:9px}
.kb-infolink:hover{background:#F1EEE7}
.kb-infolink-ico{color:#999287}
.kb-infolink-kind{color:#999287}
.kb-infolink.is-ghost{color:#746B5D}
.kb-infolink.is-ghost .kb-infolink-ico{color:#A77B42}
.kb-infolink-back .kb-infolink-ico{color:#577E9F}
/* ---- overlays, search & dialogs ---- */
.kb-overlay{background:rgba(34,30,24,.30);backdrop-filter:blur(7px)}
.kb-root .kb-search{border-radius:22px;background:#FFFFFF;color:#26241F;box-shadow:0 30px 80px rgba(40,32,20,.22),0 0 0 1px #E8E2D9}
.kb-search-head{border-bottom-color:#EEE9E1;color:#9A7239}
.kb-search-head input{color:#1F1E1B}
.kb-search-head input::placeholder{color:#A19B91}
.kb-root .kb-search-esc{border-color:#E0DAD0;color:#7E776D;background:#F8F6F1;border-radius:8px}
.kb-root .kb-search-esc:hover{background:#F0ECE5}
.kb-search-filters{align-items:center;background:#FBFAF7;border-bottom-color:#EEE9E1;gap:9px;row-gap:8px;padding:14px 22px 13px}
.kb-chip{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:30px;padding:0 14px;border-radius:999px;border:1px solid #E5DFD5;background:#FFFFFF;color:#69645B;font-size:12px;line-height:1;white-space:nowrap;box-shadow:0 1px 0 rgba(34,28,18,.02);transition:background .15s,color .15s,border-color .15s}
.kb-chip:hover{background:#F6F3ED;color:#1F1E1B;border-color:#D4CDC1}
.kb-chip.is-on{background:#1F1E1B;border-color:#1F1E1B;color:#FFFFFF}
.kb-chip-tag{background:#F8F0E3;color:#7A531F;border-color:#E8D5B8}
.kb-chip-tag:hover{background:#F2E5D2;color:#684311;border-color:#DCC3A0}
.kb-results{background:#FFFFFF;padding:12px 12px 14px}
.kb-result{position:relative;width:100%;display:grid;grid-template-columns:minmax(0,1fr) 18px;align-items:center;column-gap:12px;padding:14px 14px 14px 18px;border-radius:14px;border:1px solid transparent;background:transparent;color:#282621;text-align:left;overflow:hidden;transition:background .12s,border-color .12s}
.kb-result-main{display:flex;flex-direction:column;gap:5px;min-width:0;padding-left:2px}
.kb-result-title{font-size:14.5px;font-weight:600;color:#201F1B;line-height:1.5;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kb-result-meta{display:flex;align-items:center;gap:8px;min-width:0}
.kb-result-path{flex:0 1 auto;min-width:0;font-family:var(--kb-mono);font-size:10.5px;color:#928B80;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kb-result-meta .kb-kind{flex-shrink:0}
.kb-result-snippet{color:#666055}
.kb-result:hover{background:#F8F6F1}
.kb-result.is-active{background:#F7F3EC;border-color:#EAE0D1;box-shadow:inset 3px 0 0 #B18850}
.kb-result-go{display:inline-flex;align-items:center;justify-content:center;padding-top:0;color:#A9A195}
.kb-result.is-active .kb-result-go{color:#7F5F37}
.kb-search-state{color:#847D72}
.kb-search-empty{color:#847D72}
.kb-search-empty-title{color:#39352F}
.kb-search-foot{border-top-color:#EEE9E1;background:#FBFAF7;color:#8B8479}
.kb-search-keys kbd{color:#726B61;background:#FFFFFF;border-color:#DDD6CB}
.kb-modal{border:1px solid #E6E0D6;border-radius:22px;background:#FFFFFF;color:#26241F;box-shadow:0 30px 80px rgba(40,32,20,.22)}
.kb-modal-head h3{color:#1F1E1B}
.kb-modal-lead{color:#666056}
.kb-field > span{color:#5D574E}
.kb-field input{height:40px;border:1px solid #DDD7CD;background-color:#FBFAF7;color:#282621;border-radius:999px;padding:0 15px;font-size:13px;line-height:normal;transition:border-color .15s,background-color .15s}
.kb-field input::placeholder{color:#A19B91}
.kb-field input:hover{border-color:#CFC8BB;background-color:#FFFFFF}
.kb-field input:focus{border-color:#B38F5D;background-color:#FFFFFF}
.kb-form-error{border-color:rgba(176,80,58,.28);background:#FCF1ED;color:#944531}
.kb-root-current{background:#F8F6F1;color:#8A847A;border-radius:999px;padding:8px 14px}
.kb-root-current code{color:#3F3B35}
.kb-root-current em{color:#8B6A39}
.kb-quick-roots .kb-linkbtn{color:#8A6A3C}
.kb-settings-note{border-color:#E9DCC8;background:#FBF7F0;color:#796C5A}
.kb-settings-note b{color:#3F362B}
.kb-modal-foot{border-top-color:#EEE9E1;background:#FBFAF7}
.kb-modal-foot .kb-btn:not(.kb-btn-gold):not(.kb-btn-danger){border-color:#DDD6CB;color:#444039;background:#FFFFFF}
.kb-modal-foot .kb-btn:not(.kb-btn-gold):not(.kb-btn-danger):hover:not(:disabled){background:#F5F1EA}
.kb-conflict-ico{color:#B05840}
.kb-toast{border-color:#E4DED4;background:#FFFFFF;color:#2B2823;box-shadow:0 16px 42px rgba(40,32,20,.18)}
.kb-toast-ico{color:#55504A}
.kb-toast-success .kb-toast-ico{color:#3F8660}
.kb-toast-error{background:#FFF8F5;border-color:#E8C5B9;color:#8A3B2B}
.kb-toast-error .kb-toast-ico{color:#B0523D}
.kb-boot{background:radial-gradient(620px 420px at 50% 32%,#FFFFFF 0%,#F5F2EC 76%);color:#4F4A43}
.kb-boot-mark{border-color:#E7D7BF;background:#FFFFFF;color:#9A7239;border-radius:999px}
.kb-boot-title{color:#1F1E1B}
.kb-boot-sub{color:#898276}
.kb-spinner-dark{border-color:rgba(80,70,55,.18);border-top-color:#3D3933}
/* ---- monochrome light knowledge graph ---- */
.kb-graph-wrap{background:#FBFAF7;color:#2A2926}
.kb-graph-body{background:#FBFAF7;color:#2A2926}
.kb-graph-heading h2{color:#1F1E1B}
.kb-graph-kicker{color:#9A7A4C}
.kb-graph-heading p{color:#787268}
.kb-graph-search{border-color:#E2DCD2;background:rgba(255,255,255,.9);color:#7B756B;border-radius:999px;padding:0 13px}
.kb-graph-search:focus-within{border-color:#BEB5A6}
.kb-graph-search input{color:#24231F}
.kb-graph-search input::placeholder{color:#A09A90}
.kb-graph-search button{color:#8D877D;border-radius:999px}
.kb-graph-search button:hover{color:#1F1E1B}
.kb-graph-toggle{border-color:#E2DCD2;background:rgba(255,255,255,.9);color:#676158;border-radius:999px}
.kb-graph-toggle:hover{color:#1F1E1B;border-color:#C9C1B4}
.kb-graph-toggle.is-on{color:#1F1E1B}
.kb-toggle-dot{background:#BDB7AD}
.kb-graph-toggle.is-on .kb-toggle-dot{background:#1F1E1B;box-shadow:0 0 0 3px rgba(31,30,27,.10)}
.kb-graph-iconbtn{width:36px;height:36px;border-color:#E2DCD2;background:rgba(255,255,255,.9);color:#56514A;border-radius:999px}
.kb-graph-iconbtn:hover{color:#1F1E1B;border-color:#C9C1B4;background:#FFFFFF}
.kb-graph-legend{border-color:#E7E1D8;background:rgba(255,255,255,.82);color:#7B756B;border-radius:999px}
.kb-legend-doc{width:5px;height:5px;background:#4A4843}
.kb-legend-ghost{width:6px;height:6px;border-color:#8D8A83}
.kb-legend-line{background:rgba(90,86,79,.5)}
.kb-legend-line-soft{background:rgba(120,116,108,.3)}
.kb-graph-zoom{border-color:#E2DCD2;background:rgba(255,255,255,.92);border-radius:999px;box-shadow:0 6px 18px rgba(45,36,22,.06)}
.kb-graph-zoom button{color:#56514A;border-radius:999px}
.kb-graph-zoom button:hover{background:#F2EEE7;color:#1F1E1B}
.kb-graph-pct{color:#716B61}
.kb-graph-hint{color:#938C81}
.kb-graph-tip{border-color:#E2DCD2;background:rgba(255,255,255,.97);color:#24231F;box-shadow:0 14px 36px rgba(45,36,22,.16);border-radius:12px}
.kb-graph-tip-sub{color:#8B8479}
.kb-graph-tip-ex{color:#625C53}
.kb-graph-info{border-left-color:#E8E2D9;background:rgba(255,255,255,.97);color:#2A2926;box-shadow:-24px 0 54px rgba(45,36,22,.10)}
.kb-graph-info::-webkit-scrollbar-thumb{background:rgba(80,72,60,.18);border:2px solid transparent;background-clip:padding-box}
.kb-graph-info-kicker{color:#9A7A4C}
.kb-graph-info-close{color:#8A847A;border-radius:999px}
.kb-graph-info-close:hover{background:#F2EEE7;color:#1F1E1B}
.kb-graph-info-title{color:#1F1E1B}
.kb-graph-info-path{color:#918B80}
.kb-graph-info-desc{color:#676158}
.kb-graph-info .kb-tag{background:#F7EFE2;color:#78531F;border-color:#E8D8C0}
.kb-graph-info .kb-tag:hover{background:#EFE2CF;color:#603E12}
.kb-graph-info-stats{border-top-color:#ECE8E0;border-bottom-color:#ECE8E0}
.kb-graph-info-stats > div{border-left-color:#EEE9E1}
.kb-graph-info-stats b{color:#1F1E1B}
.kb-graph-info-stats span{color:#8C867C}
.kb-graph-info-sect span{color:#57524A}
.kb-graph-info-sect em{color:#999287}
.kb-graph-info-list button{color:#4D4841;border-radius:9px}
.kb-graph-info-list button:hover{background:#F5F2EC}
.kb-graph-info-list button em{color:#999287}
.kb-graph-dot{background:#4A4843}
.kb-graph-dot-ghost{background:transparent;border-color:#94918A}
.kb-graph-info-empty{color:#918B80}
.kb-graph-info-note{border-color:#E9E2D8;background:#F8F5EF;color:#7C766C}
.kb-graph-empty{color:#8B857B}
.kb-graph-empty-title{color:#403C36}
.kb-graph-loading{background:#FBFAF7;color:#8B857B}
.kb-graph-loading .kb-spinner{border-color:rgba(80,70,55,.18);border-top-color:#3D3933}
.kb-graph-loading-error > svg{color:#A39C90}
/* ---- graph exploration: tags, clustering, filters ---- */
.kb-graph-topright{position:absolute;right:18px;top:18px;z-index:5;display:flex;flex-direction:column;align-items:flex-end;gap:10px;max-width:calc(100% - 36px);pointer-events:none}
.kb-graph-topright > *{pointer-events:auto}
.kb-graph-tools{position:static;right:auto;top:auto;z-index:auto;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;max-width:100%}
.kb-graph-heading{max-width:min(420px,calc(100% - 36px))}
.kb-graph-search{width:188px;border-radius:999px;background:rgba(255,255,255,.92)}
.kb-graph-search input{min-width:0;width:100%;border:0;outline:0;background:transparent;font-size:12px}
.kb-graph-search button{width:20px;height:20px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0}
.kb-graph-toggle{height:36px;padding:0 12px;font-size:11.5px;background:rgba(255,255,255,.92)}
.kb-graph-toggle.is-on{background:#FCFBF8;border-color:#CFC7BA}
.kb-graph-iconbtn.is-open{background:#1F1E1D;border-color:#1F1E1D;color:#FFFFFF}
.kb-graph-iconbtn.is-open:hover{background:#33312E;border-color:#33312E;color:#FFFFFF}
.kb-graph-legend{max-width:calc(100% - 280px);background:rgba(255,255,255,.88);backdrop-filter:blur(8px)}
.kb-legend-item{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.kb-legend-tag{display:inline-block;width:6px;height:6px;border-radius:1px;background:#474540;transform:rotate(45deg)}
.kb-legend-line-tag{background:transparent!important;height:1px;border-top:1px dashed rgba(120,116,108,.6)}
.kb-legend-cluster{display:inline-block;width:13px;height:9px;border-radius:50%;border:1px dashed rgba(70,64,54,.35);background:rgba(0,0,0,.045)}
.kb-graph-hint{top:auto;bottom:62px;left:26px;max-width:calc(100% - 280px);line-height:1.6}
.kb-graph-filters{width:min(372px,calc(100vw - 64px));max-width:100%;max-height:min(560px,calc(100vh - 230px));overflow-y:auto;padding:16px 18px 15px;border:1px solid #E3DCD1;border-radius:18px;background:#FFFFFF;color:#2A2824;box-shadow:0 20px 54px rgba(45,36,22,.16);animation:kb-combo-in .14s ease}
.kb-graph-filter-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:9px}
.kb-graph-filter-head > span{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:700;color:#26241F}
.kb-graph-filter-head button{width:26px;height:26px;display:inline-flex;align-items:center;justify-content:center;border-radius:999px;color:#807A70}
.kb-graph-filter-head button:hover{background:#F4F1EB;color:#1F1E1B}
.kb-graph-filter-summary{padding:8px 11px;margin-bottom:11px;border:1px solid #EFE9DF;border-radius:10px;background:#FBFAF7;color:#817B70;font-size:11px;line-height:1.5}
.kb-graph-filter-summary b{color:#2B2823;font-family:var(--kb-mono);font-weight:600}
.kb-graph-filter-sect{margin:11px 0 0}
.kb-graph-filter-label{margin-bottom:6px;font-size:10.5px;font-weight:600;letter-spacing:.06em;color:#827B70}
.kb-graph-filter-chips{display:flex;flex-wrap:wrap;gap:6px}
.kb-graph-chip{height:28px;display:inline-flex;align-items:center;gap:5px;padding:0 11px;border:1px solid #E6E0D6;border-radius:999px;background:#FBFAF7;color:#615B52;font-size:11.5px;line-height:1;white-space:nowrap;transition:background .14s,border-color .14s,color .14s}
.kb-graph-chip:hover{background:#F4F0E9;border-color:#D7D0C4;color:#1F1E1B}
.kb-graph-chip.is-on{background:#1F1E1D;border-color:#1F1E1D;color:#FFFFFF}
.kb-graph-chip.is-on:hover{background:#33312E;border-color:#33312E;color:#FFFFFF}
.kb-graph-chip em{font-style:normal;font-family:var(--kb-mono);font-size:10px;opacity:.6}
.kb-graph-filter-note{margin:9px 0 0;font-size:10.5px;line-height:1.75;color:#8A847A}
.kb-graph-filter-note + .kb-graph-filter-note{margin-top:6px;color:#9A7C55}
.kb-graph-filter-foot{display:flex;align-items:center;gap:9px;margin-top:12px;padding-top:11px;border-top:1px solid #EEE9E1;font-size:10.5px;line-height:1.5;color:#8A847A}
.kb-graph-filter-foot .kb-btn{flex-shrink:0;height:30px;padding:0 12px;font-size:11px;border-radius:999px}
@media (max-width: 1180px){
  .kb-graph-legend{max-width:calc(100% - 36px)}
  .kb-graph-hint{display:none}
}
@media (max-width: 900px){
  .kb-graph-topright{top:86px;left:18px;right:18px;max-width:none;align-items:flex-start}
  .kb-graph-tools{justify-content:flex-start}
  .kb-graph-filters{width:100%;max-height:min(460px,calc(100vh - 330px))}
}
@media (max-width: 620px){
  .kb-graph-legend{gap:8px 12px;font-size:10px}
  .kb-graph-search{width:100%}
}
/* ---- statistics page ---- */
.kb-stats-wrap{flex:1;min-height:0;display:flex;min-width:0}
.kb-stats{flex:1;min-width:0;min-height:0;overflow-y:auto;padding:38px 46px 64px;background:radial-gradient(900px 320px at 88% -8%,rgba(196,168,120,.16),transparent 64%),#FBFAF7;color:#26241F}
.kb-stats-inner{max-width:1160px;margin:0 auto}
.kb-stats-head{display:flex;align-items:flex-end;justify-content:space-between;gap:20px;margin-bottom:26px}
.kb-stats-head h1{font-family:var(--kb-serif);font-size:34px;line-height:1.3;letter-spacing:.025em;color:#1F1E1B;margin:7px 0 7px;font-weight:700}
.kb-stats-head p{margin:0;max-width:560px;color:#766F65;font-size:12.5px;line-height:1.85}
.kb-stats-head-actions{display:flex;align-items:center;gap:8px;flex-shrink:0}
.kb-stats-loading{min-height:360px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:#827B70;font-size:12.5px}
.kb-stats-error{display:flex;align-items:center;justify-content:center;gap:8px;padding:48px 24px;border:1px solid #E8C9BD;border-radius:18px;background:#FFF9F6;color:#91432F;font-size:13px}
.kb-stats-grid{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:16px}
.kb-stat-card{background:#FFFFFF;border:1px solid #E9E4DB;border-radius:20px;padding:21px 23px;box-shadow:0 8px 26px rgba(45,36,22,.045);min-width:0}
.kb-stats-overview{grid-column:span 12;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));padding:0;overflow:hidden}
.kb-stat-big{padding:22px 24px 21px;border-left:1px solid #EEE9E0;min-width:0}
.kb-stat-big:first-child{border-left:0}
.kb-stat-number{font-family:var(--kb-serif);font-size:31px;line-height:1.1;font-weight:700;color:#1F1E1B;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kb-stat-label{display:block;margin-top:7px;font-size:11.5px;font-weight:600;letter-spacing:.08em;color:#59544C}
.kb-stat-hint{display:block;margin-top:5px;font-size:10.5px;line-height:1.55;color:#999287;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kb-stat-card-title{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin:0 0 16px}
.kb-stat-card-title h2{font-family:var(--kb-serif);font-size:18px;line-height:1.4;font-weight:700;color:#26241F;margin:0;letter-spacing:.02em}
.kb-stat-card-title span{font-size:10.5px;color:#9B9489;letter-spacing:.03em;white-space:nowrap}
.kb-stats-kinds{grid-column:span 5}
.kb-stats-tags{grid-column:span 3}
.kb-stats-docs{grid-column:span 4}
.kb-stats-folders{grid-column:span 4}
.kb-stats-recent{grid-column:span 8}
.kb-stats-row{display:grid;grid-template-columns:minmax(72px,auto) minmax(30px,1fr) auto;align-items:center;gap:10px;margin:11px 0;font-size:12px}
.kb-stats-row-label{color:#5F594F;white-space:nowrap;display:inline-flex;align-items:center;gap:7px;min-width:0}
.kb-stats-row-dot{width:6px;height:6px;border-radius:50%;flex-shrink:0;background:#B5AEA2}
.kb-stats-bar{height:5px;border-radius:999px;background:#F0ECE5;overflow:hidden}
.kb-stats-bar i{display:block;height:100%;width:var(--kb-bar,0%);min-width:3px;border-radius:999px;background:#8A7A62}
.kb-stat-card .kb-stats-bar i{background:linear-gradient(90deg,#C6B59C,#8F7858)}
.kb-stats-row-value{font-family:var(--kb-mono);font-size:10.5px;color:#8C857A;white-space:nowrap;text-align:right}
.kb-stats-tagcloud{display:flex;flex-wrap:wrap;gap:7px}
.kb-stats-tag{display:inline-flex;align-items:center;gap:5px;height:29px;padding:0 11px;border-radius:999px;border:1px solid #E7D7BF;background:#F9F2E7;color:#73501F;font-size:11.5px;transition:background .15s,border-color .15s}
.kb-stats-tag em{font-style:normal;font-family:var(--kb-mono);font-size:10px;color:#A28762}
.kb-stats-tag:hover{background:#F1E5D2;border-color:#D9C09A}
.kb-stats-empty{padding:12px 0 4px;color:#999287;font-size:12px;line-height:1.8}
.kb-stats-list{display:flex;flex-direction:column;gap:2px}
.kb-stats-item{width:100%;display:flex;align-items:center;gap:11px;padding:8px 8px;margin:0 -8px;border-radius:11px;color:#37342F;transition:background .12s}
.kb-stats-item:hover{background:#F8F5EF}
.kb-stats-item-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.kb-stats-item-main b{font-size:13px;font-weight:600;color:#292723;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kb-stats-item-main span{font-family:var(--kb-mono);font-size:10px;color:#979084;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kb-stats-item-value{flex-shrink:0;font-family:var(--kb-mono);font-size:10px;color:#91897E;white-space:nowrap}
.kb-stats-item .kb-kind{flex-shrink:0}
.kb-stats-folders .kb-stats-row{grid-template-columns:minmax(70px,110px) minmax(30px,1fr) auto}
.kb-stats-foot{margin-top:18px;display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap;color:#A09A90;font-size:10.5px;line-height:1.7}
/* ---- custom folder picker (native select popups cannot be themed) ---- */
.kb-overlay{transform:translateZ(0)}
.kb-combo{position:relative}
.kb-combo-trigger{width:100%;height:40px;display:flex;align-items:center;gap:9px;border:1px solid #DDD7CD;border-radius:999px;background-color:#FBFAF7;color:#282621;padding:0 15px;font-size:13px;line-height:1;text-align:left;transition:border-color .15s,background-color .15s,box-shadow .15s}
.kb-combo-trigger:hover:not(:disabled){border-color:#CFC8BB;background-color:#FFFFFF}
.kb-combo-trigger:focus-visible{outline:none;border-color:#B38F5D;background-color:#FFFFFF;box-shadow:0 0 0 3px rgba(179,143,93,.18)}
.kb-combo-trigger.is-open{border-color:#B38F5D;background-color:#FFFFFF;box-shadow:0 0 0 3px rgba(179,143,93,.14)}
.kb-combo-trigger:disabled{cursor:default;opacity:.6}
.kb-combo-lead{display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;color:#A58252}
.kb-combo-value{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#282621}
.kb-combo-caret{flex-shrink:0;color:#847C70;transition:transform .16s ease}
.kb-combo-trigger.is-open .kb-combo-caret{transform:rotate(180deg)}
.kb-combo-menu{position:fixed;z-index:80;display:flex;flex-direction:column;gap:2px;padding:6px;overflow-y:auto;overscroll-behavior:contain;border:1px solid #E3DCD1;border-radius:16px;background-color:#FFFFFF;color:#282621;box-shadow:0 18px 44px rgba(40,32,20,.20),0 2px 6px rgba(40,32,20,.06);animation:kb-combo-in .12s ease-out}
@keyframes kb-combo-in{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
.kb-combo-option{flex-shrink:0;width:100%;min-height:38px;display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:11px;background-color:transparent;color:#3D3933;font-size:12.5px;line-height:1.35;text-align:left;transition:background-color .1s,color .1s}
.kb-combo-option:hover,.kb-combo-option:focus-visible{outline:none;background-color:#F7F3EC;color:#1F1E1B}
.kb-combo-option.is-selected{background-color:#F4EDE1;color:#2B251D;font-weight:600}
.kb-combo-option.is-selected:focus-visible{background-color:#EFE6D7}
.kb-combo-option-ico{display:inline-flex;align-items:center;flex-shrink:0;color:#A18E70}
.kb-combo-option.is-selected .kb-combo-option-ico{color:#9A7239}
.kb-combo-option-text{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kb-combo-option-count{flex-shrink:0;font-family:var(--kb-mono);font-size:10px;font-weight:400;color:#9A9387}
.kb-combo-option-check{display:inline-flex;align-items:center;flex-shrink:0;color:#9A7239}
@media (prefers-reduced-motion:reduce){.kb-combo-menu{animation:none}.kb-combo-caret{transition:none}}

/* ---- file management: tree tools, import, trash, history ---- */
.kb-tree-rowwrap{display:flex;align-items:center;gap:2px;position:relative}
.kb-tree-rowwrap > .kb-tree-row{flex:1;min-width:0;width:auto}
.kb-tree-more{flex:0 0 auto;width:25px;height:25px;display:inline-flex;align-items:center;justify-content:center;border-radius:999px;color:#8E877D;background:transparent;opacity:0;transition:opacity .12s,background-color .12s,color .12s}
.kb-tree-rowwrap:hover .kb-tree-more,.kb-tree-more:focus-visible{opacity:1}
.kb-tree-more:hover,.kb-tree-more:focus-visible{background:#EFE9DF;color:#1F1E1B;outline:none}
.kb-tree-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:0 8px 10px;margin-bottom:6px;border-bottom:1px solid #ECE8E0}
.kb-tree-action{display:inline-flex;align-items:center;gap:5px;height:27px;padding:0 9px;border:1px solid #E6E0D7;border-radius:999px;background:#FFFFFF;color:#5F5A52;font-size:11px;line-height:1;transition:border-color .12s,background-color .12s,color .12s}
.kb-tree-action:hover:not(:disabled){border-color:#CFC8BB;background:#F7F4EF;color:#1F1E1B}
.kb-tree-action:focus-visible{outline:none;border-color:#B38F5D;box-shadow:0 0 0 3px rgba(179,143,93,.16)}
.kb-tree-action:disabled{opacity:.45;cursor:default}
.kb-tree-action svg{color:#9A7239}
.kb-modal-wide{width:min(680px,100%)}
.kb-manage-form{display:flex;flex-direction:column;gap:0}
.kb-manage-note{margin:2px 0 10px;color:#7F786E;font-size:11.5px;line-height:1.7}
.kb-manage-readonly{color:#9C4637}
.kb-manage-sub{margin:4px 0 0;color:#8A8278;font-size:11.5px;line-height:1.5;word-break:break-all}
.kb-manage-title{display:flex;align-items:center;gap:8px;min-width:0}
.kb-manage-title > span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kb-manage-title > svg{flex-shrink:0;color:#9A7239}
.kb-dropzone{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:14px;margin-bottom:10px;border:1px dashed #D8D0C3;border-radius:16px;background:#FBFAF7;color:#6F685E;transition:border-color .15s,background-color .15s}
.kb-dropzone.is-drag{border-color:#B38F5D;background:#F7F2E9}
.kb-fileinput{position:absolute;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none}
.kb-dropzone-hint{font-size:11.5px;color:#8F887D}
.kb-import-list{list-style:none;margin:0 0 10px;padding:4px;max-height:140px;overflow-y:auto;border:1px solid #EEE9E0;border-radius:12px;background:#FCFBF9}
.kb-import-list li{display:flex;align-items:center;gap:7px;padding:5px 8px;font-size:11.5px;color:#4D4942}
.kb-import-list li svg{flex-shrink:0;color:#9A8B72}
.kb-import-list li span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kb-import-list li em{flex-shrink:0;font-style:normal;font-size:10px;color:#9A9387;font-family:var(--kb-mono)}
.kb-manage-progress{margin-bottom:9px;padding:8px 12px;border:1px solid #E8E0D2;border-radius:11px;background:#FAF6EF;color:#6F5B3D;font-size:11.5px}
.kb-trash-list{list-style:none;margin:0 0 8px;padding:0;display:flex;flex-direction:column;gap:8px}
.kb-trash-item{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 12px;border:1px solid #EAE5DC;border-radius:14px;background:#FCFBF9}
.kb-trash-ico{flex:0 0 auto;width:32px;height:32px;display:inline-flex;align-items:center;justify-content:center;border-radius:10px;background:#F3EFE7;color:#8D7450}
.kb-trash-main{flex:1;min-width:120px;display:flex;flex-direction:column;gap:3px}
.kb-trash-main b{font-size:12.5px;font-weight:600;color:#3D3933;word-break:break-all}
.kb-trash-main span{font-size:10.5px;color:#918A80;line-height:1.5;word-break:break-all}
.kb-trash-actions{display:flex;align-items:center;gap:5px;flex-shrink:0;flex-wrap:wrap}
.kb-trash-confirm{display:flex;align-items:center;justify-content:flex-end;gap:6px;flex-wrap:wrap;flex:0 0 auto;font-size:11px;color:#8A5A46}
.kb-manage-confirm{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 14px;border:1px solid #E8C9BF;border-radius:14px;background:#FCF3F0;color:#7A3E32;font-size:12px;line-height:1.6}
.kb-manage-confirm > div{display:flex;align-items:center;gap:6px;flex-shrink:0}
.kb-manage-empty{display:flex;flex-direction:column;align-items:center;gap:7px;padding:36px 20px;text-align:center;color:#8A8278;font-size:12px;line-height:1.7}
.kb-manage-empty > svg{color:#B7AE9E}
.kb-manage-empty > b{color:#48443D;font-size:13px}
.kb-manage-loading{display:flex;align-items:center;gap:8px;color:#7F786E;font-size:12px;padding:12px 0}
.kb-manage-form > .kb-manage-loading,.kb-manage-form > .kb-manage-empty{margin:0}
.kb-manage-section{padding:13px 0 12px;border-top:1px solid #EEE9E0}
.kb-manage-section:first-of-type{border-top:0;padding-top:2px}
.kb-manage-section > h3{margin:0 0 10px;font-size:11.5px;font-weight:600;letter-spacing:.03em;color:#5E584F}
.kb-manage-section > h3 > em{font-style:normal;font-weight:400;color:#A0998E;margin-left:6px;font-size:10.5px}
.kb-manage-inline{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.kb-manage-actions{margin-top:9px}
.kb-manage-input{flex:1;min-width:160px;height:36px;padding:0 13px;border:1px solid #DDD7CD;border-radius:999px;background:#FBFAF7;color:#282621;font-size:13px;line-height:normal;outline:none;transition:border-color .15s,background-color .15s,box-shadow .15s}
.kb-manage-input:hover{border-color:#CFC8BB;background:#FFFFFF}
.kb-manage-input:focus{border-color:#B38F5D;background:#FFFFFF;box-shadow:0 0 0 3px rgba(179,143,93,.16)}
.kb-manage-input:disabled{opacity:.6;cursor:default}
.kb-manage-hint{margin:8px 0 0;color:#918A80;font-size:11px;line-height:1.65;flex:1;min-width:140px}
.kb-manage-section > .kb-manage-hint{margin-top:8px}
.kb-manage-danger > h3{color:#9C4637}
.kb-version-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:7px}
.kb-version-item{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:9px 12px;border:1px solid #EAE5DC;border-radius:12px;background:#FCFBF9}
.kb-version-item > div:first-child{display:flex;flex-direction:column;gap:2px;font-size:11.5px}
.kb-version-item > div:first-child b{color:#47423B;font-weight:600}
.kb-version-item > div:first-child span{color:#918A80;font-size:10.5px}
.kb-version-confirm{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:11px;color:#7A5B2F}
.kb-version-confirm > div{display:flex;align-items:center;gap:6px}
.kb-btn-quiet-danger{color:#9C4637}
.kb-btn-quiet-danger:hover{background:rgba(156,70,55,.08);color:#7A352B}
/* ---- paginated search & persistent index ---- */
.kb-search-more{display:flex;justify-content:center;padding:8px 0 2px}
.kb-search-more .kb-btn{margin:0;height:32px;border:1px solid #DED8CE;border-radius:999px;padding:0 16px;background:#FFFFFF;color:#5B554D;font-size:12px}
.kb-search-more .kb-btn:hover:not(:disabled){border-color:#CFC6B8;background:#F8F5EF;color:#26231F}
.kb-search-more .kb-btn:disabled{opacity:.6;cursor:default}
.kb-search-engine{display:inline-flex;align-items:center;margin-left:8px;padding:1px 7px;border-radius:999px;background:#F1ECE3;color:#766D60;font-family:var(--kb-mono);font-size:10px;line-height:1.6;white-space:nowrap;vertical-align:baseline}
.kb-search-engine.is-warn{background:#FCEDE6;color:#97472F}
.kb-index-card{margin-top:14px;padding:14px 15px;border:1px solid #EAE2D6;border-radius:16px;background:#FCFBF9}
.kb-index-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.kb-index-head > div{display:flex;flex-direction:column;gap:2px}
.kb-index-kicker{font-family:var(--kb-mono);font-size:9.5px;letter-spacing:.13em;color:#A08A68}
.kb-index-head b{font-size:13px;color:#2F2C27;font-weight:600}
.kb-index-badge{display:inline-flex;align-items:center;height:22px;padding:0 10px;border:1px solid #DCE7D9;border-radius:999px;background:#F1F7EF;color:#426648;font-family:var(--kb-mono);font-size:10px;white-space:nowrap}
.kb-index-badge.is-warn{border-color:#EBCDBF;background:#FCEFE8;color:#97472F}
.kb-index-meta{display:flex;flex-wrap:wrap;gap:6px 12px;margin-top:9px;font-size:11px;line-height:1.6;color:#817A70}
.kb-index-error{display:flex;align-items:flex-start;gap:6px;margin-top:8px;color:#944531;font-size:11px;line-height:1.6}
.kb-index-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:10px}
.kb-index-actions .kb-btn{margin-top:0}
.kb-index-actions .kb-manage-hint{margin:0;flex:1;min-width:180px}
.kb-index-actions .kb-form-error{flex-basis:100%;margin:0}

/* ---- smart collections, tag manager & tag source ---- */
.kb-nav-tabs{gap:2px}
.kb-nav-tabs > button[role=tab]{flex:1;padding-left:6px;padding-right:6px;white-space:nowrap}
.kb-tagcloud-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 2px 10px}
.kb-tagcloud-title{font-size:11px;font-weight:600;letter-spacing:.04em;color:#8B8478}
.kb-tagcloud-manage{display:inline-flex;align-items:center;gap:4px;height:25px;padding:0 9px;border:1px solid #E4DED5;border-radius:999px;background:#FFFFFF;color:#5E574D;font-size:10.5px;line-height:1;transition:background-color .12s,border-color .12s,color .12s}
.kb-tagcloud-manage:hover:not(:disabled){background:#F6F3ED;border-color:#D0C8BC;color:#1F1E1B}
.kb-tagcloud-manage:disabled{opacity:.45;cursor:default}
.kb-tagcloud-hint{display:block;margin-top:10px}
.kb-collections-nav{display:flex;flex-direction:column;gap:6px}
.kb-collections-new{display:flex;align-items:center;justify-content:center;gap:6px;height:34px;margin-bottom:2px;border:1px dashed #D8CFC1;border-radius:12px;background:#FFFFFF;color:#67563E;font-size:12px;transition:background-color .12s,border-color .12s,color .12s}
.kb-collections-new:hover{background:#F8F4ED;border-color:#C7B79F;color:#3D2F1D}
.kb-collections-new svg{color:#9A7239}
.kb-collection-row{display:flex;align-items:center;gap:10px;padding:9px 11px;border:1px solid transparent;border-radius:12px;background:transparent;text-align:left;transition:background-color .12s,border-color .12s}
.kb-collection-row:hover{background:#F2EFE9}
.kb-collection-row.is-active{background:#F4EDE1;border-color:#E5D6BE;box-shadow:inset 2px 0 0 #9A7239}
.kb-collection-rowmain{display:flex;flex-direction:column;gap:2px;flex:1;min-width:0}
.kb-collection-rowmain b{font-size:12.5px;font-weight:600;color:#2F2B26;line-height:1.5;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kb-collection-rowmain small{font-size:10.5px;color:#90897E;line-height:1.5;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kb-collection-row em{flex-shrink:0;min-width:22px;height:20px;display:inline-flex;align-items:center;justify-content:center;padding:0 6px;border-radius:999px;background:#F0ECE4;color:#80786D;font-style:normal;font-family:var(--kb-mono);font-size:10px}
.kb-collection-row.is-active em{background:#EADDC8;color:#6E5227}
.kb-collections-hint{margin-top:2px;padding:0 3px}

.kb-tagorigin{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:8px}
.kb-tagsource{display:inline-flex;align-items:center;height:20px;padding:0 8px;border:1px solid #E8E3DA;border-radius:999px;background:#F5F3EE;color:#8A8276;font-size:10px;line-height:1;white-space:nowrap}
.kb-tagsource-meta{border-color:#E8D8C0;background:#F8F1E5;color:#77552A}
.kb-tagsource-frontmatter{border-color:#D5E2D8;background:#EEF4F0;color:#486650}
.kb-tagwrite{display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 9px;border:1px solid #E4D3B9;border-radius:999px;background:#FCF8F0;color:#6F5127;font-size:10.5px;line-height:1;white-space:nowrap;transition:background-color .12s,border-color .12s,color .12s}
.kb-tagwrite:hover:not(:disabled){background:#F5EAD8;border-color:#D6BF9C;color:#4F3513}
.kb-tagwrite:disabled{opacity:.55;cursor:default}
.kb-tagwrite svg{flex-shrink:0}

.kb-chip-save{margin-left:auto;border-style:dashed;border-color:#DCCDB8;background:#FBF6ED;color:#765A32}
.kb-chip-save:hover{background:#F5EBDD;border-color:#CDB896;color:#5D431E}
.kb-chip-save svg{color:#9A7239}

.kb-collection{flex:1;min-height:0;overflow-y:auto;padding:28px 34px 48px;background:radial-gradient(760px 420px at 92% -8%,rgba(190,158,108,.13),transparent 64%),#FCFAF6}
.kb-collection-head{max-width:1100px;margin:0 auto;padding:26px 28px 22px;border:1px solid #EAE3D8;border-radius:22px;background:rgba(255,255,255,.92);box-shadow:0 12px 36px rgba(60,45,25,.05)}
.kb-collection-top{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap}
.kb-collection-title{min-width:0;flex:1}
.kb-collection-title h1{margin:8px 0 0;font-size:30px;font-weight:600;letter-spacing:.01em;color:#1F1E1B;line-height:1.3;word-break:break-word}
.kb-collection-title p{margin:9px 0 0;max-width:62ch;color:#6C655B;font-size:13px;line-height:1.8}
.kb-collection-actions{display:flex;align-items:center;gap:8px;flex-shrink:0}
.kb-collection-actions .kb-btn{margin-top:0;height:33px;border-radius:999px;padding:0 13px;display:inline-flex;align-items:center;gap:5px}
.kb-collection-rules{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:18px;padding-top:15px;border-top:1px solid #F0ECE5}
.kb-collection-count{font-size:12px;color:#7D766B;margin-right:3px;white-space:nowrap}
.kb-collection-count b{font-family:var(--kb-mono);font-size:16px;color:#2D2A25;margin-right:3px}
.kb-rulechip{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 10px;border:1px solid #EAE1D4;border-radius:999px;background:#FAF7F1;color:#5F564A;font-size:11px;line-height:1;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kb-rulechip em{font-style:normal;color:#A1937F;font-size:10px}
.kb-collection-note{margin-left:auto;font-size:10.5px;color:#9A9388;white-space:nowrap}
.kb-collection-body{max-width:1100px;margin:18px auto 0;min-height:160px}
.kb-collection-state{display:flex;align-items:center;gap:9px;padding:26px 6px;color:#7F786D;font-size:12.5px}
.kb-collection-error{justify-content:space-between;gap:12px;flex-wrap:wrap;padding:16px 18px;border:1px solid rgba(176,80,58,.25);border-radius:16px;background:#FCF1ED;color:#8A4334}
.kb-collection-error > div{flex:1;min-width:160px;display:flex;flex-direction:column;gap:3px}
.kb-collection-error b{font-size:12.5px}
.kb-collection-error span{font-size:11.5px;line-height:1.6}
.kb-collection-empty{display:flex;flex-direction:column;align-items:center;gap:8px;padding:52px 20px;border:1px dashed #DDD4C6;border-radius:20px;background:rgba(255,255,255,.6);text-align:center;color:#8B8378;font-size:12px;line-height:1.7}
.kb-collection-empty-ico{width:54px;height:54px;display:inline-flex;align-items:center;justify-content:center;margin-bottom:3px;border:1px solid #E9DECE;border-radius:18px;background:#FBF6EE;color:#9A7A4C}
.kb-collection-empty b{color:#3B3731;font-size:14px}
.kb-collection-empty .kb-btn{margin-top:6px}
.kb-collection-results{display:flex;flex-direction:column;gap:6px;padding:0;background:transparent;overflow:visible}
.kb-collection-item{border-color:#ECE6DC;background:rgba(255,255,255,.84);box-shadow:0 3px 12px rgba(60,45,25,.03);padding:15px 16px 15px 20px}
.kb-collection-item:hover{background:#FFFFFF;border-color:#DDD2C1}
.kb-collection-item .kb-result-go{color:#A39A8D}
.kb-collection-foot{max-width:1100px;margin:14px auto 0;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:0 4px;color:#9A9388;font-size:10.5px;line-height:1.7}
.kb-collection-engine{font-family:var(--kb-mono);font-size:9.5px;padding:2px 8px;border:1px solid #E5DDD0;border-radius:999px;background:#FFFFFF;color:#7C7264;white-space:nowrap}

.kb-modal-collection{width:min(560px,100%)}
.kb-modal-collection .kb-modal-body{padding-bottom:10px}
.kb-collection-divider{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:4px 0 14px;padding-top:13px;border-top:1px solid #EEE9E1;color:#5D574E;font-size:11.5px;font-weight:600}
.kb-collection-divider em{font-style:normal;font-weight:400;color:#9A9287;font-size:10.5px}
.kb-collection-kinds{display:flex;flex-wrap:wrap;gap:7px}
.kb-collection-editor-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.kb-collection-preview{font-size:11.5px;color:#8A6A3C;line-height:1.6}
.kb-collection-preview.is-error{color:#97472F}
.kb-collection-foot-btns{display:flex;align-items:center;gap:8px;flex-shrink:0}
.kb-collection-foot-btns .kb-btn{margin:0}

.kb-tagmanager-toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px}
.kb-tagmanager-search{flex:1;min-width:180px;display:flex;align-items:center;gap:7px;height:36px;padding:0 12px;border:1px solid #DDD7CD;border-radius:999px;background:#FBFAF7;color:#8B8479;transition:border-color .15s,background-color .15s,box-shadow .15s}
.kb-tagmanager-search:focus-within{border-color:#B38F5D;background:#FFFFFF;box-shadow:0 0 0 3px rgba(179,143,93,.14)}
.kb-tagmanager-search svg{flex-shrink:0}
.kb-tagmanager-search input{flex:1;min-width:0;height:30px;padding:0;border:0;outline:none;background:transparent;color:#282621;font-size:12.5px;line-height:1}
.kb-tagmanager-all{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:#655F56;cursor:pointer}
.kb-tagmanager-check,.kb-tagmanager-all input{appearance:auto;-webkit-appearance:checkbox;width:15px;height:15px;margin:0;accent-color:#8C6A3A;cursor:pointer;flex-shrink:0}
.kb-tagmanager-all input:disabled,.kb-tagmanager-check:disabled{opacity:.5;cursor:default}
.kb-tagmanager-total{font-family:var(--kb-mono);font-size:10px;color:#999286;white-space:nowrap}
.kb-tagmanager-list{display:flex;flex-direction:column;gap:4px;max-height:300px;overflow-y:auto;margin:0 -4px 12px;padding:2px 4px}
.kb-tagmanager-row{display:flex;align-items:center;gap:10px;min-height:46px;padding:7px 10px;border:1px solid transparent;border-radius:12px;transition:background-color .12s,border-color .12s}
.kb-tagmanager-row:hover{background:#FAF8F4}
.kb-tagmanager-row.is-selected{background:#F8F3EA;border-color:#E9DECC}
.kb-tagmanager-row.is-editing{background:#FFFFFF;border-color:#DED7CC}
.kb-tagmanager-main{flex:1;min-width:0;display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.kb-tagmanager-name{font-size:13px;font-weight:600;color:#2C2924;word-break:break-all}
.kb-tagmanager-meta{font-size:10.5px;color:#928B80;line-height:1.6;white-space:nowrap}
.kb-tagmanager-meta i{font-style:normal;margin:0 3px;color:#C2BBAF}
.kb-tagmanager-rename{flex:1;display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
.kb-tagmanager-hash{color:#9A7239;font-weight:600}
.kb-tagmanager-rename input{flex:1;min-width:120px;height:32px;padding:0 12px;border:1px solid #DDD7CD;border-radius:999px;background:#FBFAF7;color:#282621;font-size:12.5px;outline:none}
.kb-tagmanager-rename input:focus{border-color:#B38F5D;background:#FFFFFF;box-shadow:0 0 0 3px rgba(179,143,93,.14)}
.kb-tagmanager .kb-btn{margin-top:0}
.kb-tagmanager .kb-btn-sm{height:30px;padding:0 11px;border-radius:999px}
.kb-tagmanager-merge{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;padding:12px 14px;border:1px dashed #D8D0C3;border-radius:15px;background:#FBFAF7}
.kb-tagmanager-merge.has-selection{border-style:solid;border-color:#E5D5BC;background:#FBF6ED}
.kb-tagmanager-mergemark{flex:0 0 auto;width:34px;height:34px;display:inline-flex;align-items:center;justify-content:center;border-radius:11px;background:#F0ECE4;color:#8A8071}
.kb-tagmanager-merge.has-selection .kb-tagmanager-mergemark{background:#F2E5CF;color:#8C6735}
.kb-tagmanager-mergecopy{flex:1;min-width:160px;display:flex;flex-direction:column;gap:3px}
.kb-tagmanager-mergecopy b{font-size:12px;color:#37332D;line-height:1.55;word-break:break-word}
.kb-tagmanager-mergecopy span{font-size:11px;color:#8A8277;line-height:1.55}
.kb-tagmanager-mergeact{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.kb-tagmanager-mergeact input{width:150px;height:34px;padding:0 12px;border:1px solid #DDD7CD;border-radius:999px;background:#FFFFFF;color:#282621;font-size:12px;outline:none}
.kb-tagmanager-mergeact input:focus{border-color:#B38F5D;box-shadow:0 0 0 3px rgba(179,143,93,.14)}
.kb-tagmanager-mergeact .kb-btn{height:34px}
.kb-tagmanager-empty{padding:28px 16px;border:1px dashed #E1D9CC;border-radius:14px;background:#FBFAF7;text-align:center;color:#8A8277;font-size:12px;line-height:1.7;margin-bottom:12px}
.kb-tagmanager-footnote{flex:1;min-width:180px;font-size:11px;line-height:1.6;color:#8A8277;padding-right:12px}

@media (max-width:1180px){
  .kb-headbtn-stats span{display:none}
  .kb-headbtn-stats{width:34px;padding:0}
  .kb-headbtn-drafts span{display:none}
  .kb-headbtn-drafts{width:34px;padding:0}
  .kb-stats{padding:32px 30px 56px}
  .kb-stat-big{padding:19px 17px}
  .kb-stat-number{font-size:27px}
  .kb-stats-kinds{grid-column:span 6}
  .kb-stats-tags{grid-column:span 6}
  .kb-stats-docs{grid-column:span 6}
  .kb-stats-recent{grid-column:span 6}
  .kb-stats-folders{grid-column:span 12}
  .kb-collection{padding:24px 24px 44px}
}
@media (max-width:860px){
  .kb-stats{padding:28px 20px 48px}
  .kb-stats-head{align-items:flex-start;flex-direction:column}
  .kb-stats-head h1{font-size:29px}
  .kb-stats-overview{grid-template-columns:repeat(2,minmax(0,1fr))}
  .kb-stat-big{border-left:0;border-top:1px solid #EEE9E0;padding:17px 19px}
  .kb-stat-big:first-child{border-top:0}
  .kb-stat-card{padding:18px 18px;border-radius:17px}
  .kb-stats-kinds,.kb-stats-tags,.kb-stats-docs,.kb-stats-recent,.kb-stats-folders{grid-column:span 12}
  .kb-collection{padding:20px 16px 36px}
  .kb-collection-head{padding:20px 18px}
  .kb-collection-title h1{font-size:26px}
  .kb-collection-note{margin-left:0;width:100%}
  .kb-tagmanager-mergeact{width:100%}
  .kb-tagmanager-mergeact input{flex:1;width:auto}
  .kb-chip-save{margin-left:0}
}

/* ---- CodeMirror editor, split preview & autosave ---- */
.kb-editbar{height:auto;flex:0 0 auto;min-height:46px;padding:7px 18px;gap:10px 14px;flex-wrap:wrap}
.kb-editsettings{display:flex;align-items:center;justify-content:flex-end;gap:9px;flex-wrap:wrap;min-width:0;margin-left:auto}
.kb-editeseg{display:inline-flex;align-items:center;gap:2px;padding:2px;border:1px solid #E0D9CD;border-radius:999px;background:#F8F5EF;flex-shrink:0}
.kb-editeseg button{height:26px;display:inline-flex;align-items:center;gap:5px;padding:0 11px;border-radius:999px;color:#6A645A;background:transparent;font-size:11px;line-height:1;white-space:nowrap;transition:background-color .15s,color .15s,box-shadow .15s}
.kb-editeseg button:hover{color:#1F1E1B;background:#F1ECE3}
.kb-editeseg button:focus-visible{outline:none;box-shadow:0 0 0 3px rgba(179,143,93,.22)}
.kb-editeseg button.is-on{background:#FFFFFF;color:#1F1E1B;font-weight:600;box-shadow:0 1px 3px rgba(45,35,20,.13)}
.kb-editeseg button.is-on svg{color:#9A7239}
.kb-autosave{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 8px 0 6px;border-radius:999px;color:#6B655C;background:transparent;font-size:11px;line-height:1;white-space:nowrap;flex-shrink:0}
.kb-autosave:hover:not(:disabled){background:#EFEAE1;color:#1F1E1B}
.kb-autosave:focus-visible{outline:none;box-shadow:0 0 0 3px rgba(179,143,93,.2)}
.kb-autosave:disabled{opacity:.5;cursor:default}
.kb-autosave-track{width:26px;height:15px;border-radius:999px;background:#D5CEC2;position:relative;transition:background-color .15s;flex-shrink:0}
.kb-autosave-thumb{position:absolute;top:2px;left:2px;width:11px;height:11px;border-radius:50%;background:#FFFFFF;box-shadow:0 1px 2px rgba(40,30,20,.25);transition:transform .15s}
.kb-autosave.is-on .kb-autosave-track{background:#9A7239}
.kb-autosave.is-on .kb-autosave-thumb{transform:translateX(11px)}
.kb-autosave.is-paused .kb-autosave-track{background:#B8755B}
.kb-edithint{font-size:10.5px;color:#918A7F;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:310px;line-height:1.4}
.kb-editorwrap{background:#F8F5EF}
.kb-editor-split{flex:1;min-height:0;display:flex;flex-direction:row;background:#FFFDF9;overflow:hidden}
.kb-editor-split > .kb-editor-pane{flex:1;min-width:0;min-height:0;display:flex;background:#FFFDF9;overflow:hidden}
.kb-cm-host{flex:1;min-width:0;min-height:0;height:100%;display:flex;overflow:hidden;background:#FFFDF9}
.kb-cm-host .cm-editor{flex:1;min-width:0;height:100%}
.kb-cm-host .cm-scroller{overflow:auto}
.kb-cm-host .cm-search{display:flex;align-items:center;flex-wrap:wrap;gap:6px;padding:6px 8px}
.kb-cm-host .cm-search label{font-size:11px;color:#6B655C;display:inline-flex;align-items:center;gap:4px}
.kb-cm-host .cm-search input[type="text"]{height:27px;border:1px solid #DDD7CD;border-radius:999px;background:#FFFFFF;padding:0 10px;font-size:11px;color:#282621}
.kb-cm-host .cm-search button{font-size:11px;border-radius:999px;padding:3px 9px;color:#4B463F}
.kb-cm-host .cm-search button:hover{background:#F1ECE3;color:#1F1E1B}
.kb-cm-host .cm-search button[name="close"]{font-size:16px;padding:0 7px}
.kb-split-preview{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;overflow-y:auto;border-left:1px solid #E7E0D5;background:radial-gradient(900px 300px at 60% 0,#FFFFFF 0%,rgba(255,255,255,.2) 70%),#FFFDF9}
.kb-split-paper{flex:1;min-width:0;width:100%;max-width:none;padding:0 34px 64px;box-sizing:border-box}
.kb-split-head{position:sticky;top:0;z-index:3;display:flex;align-items:center;justify-content:space-between;gap:10px;height:38px;margin:0 -34px 16px;padding:0 24px;border-bottom:1px solid #EDE7DC;background:rgba(253,251,247,.94);backdrop-filter:blur(6px);color:#7A7266;font-size:10.5px;letter-spacing:.05em}
.kb-split-head span{display:inline-flex;align-items:center;gap:6px;font-weight:600;color:#5F594F}
.kb-split-head svg{color:#9A7239}
.kb-split-head em{font-style:normal;color:#9C9387}
.kb-split-paper .kb-markdown{padding-top:6px}
@media (max-width:1180px){
  .kb-edithint{display:none}
  .kb-split-paper{padding:0 26px 52px}
  .kb-split-head{margin-left:-26px;margin-right:-26px;padding:0 18px}
}
@media (max-width:940px){
  .kb-editbar{padding:7px 12px}
  .kb-editor-split.is-split{flex-direction:column;overflow:auto}
  .kb-editor-split.is-split > .kb-editor-pane{flex:0 0 auto;height:52%;min-height:220px;border-bottom:1px solid #E7E0D5}
  .kb-editor-split.is-split > .kb-split-preview{flex:1 1 auto;min-height:240px;border-left:0;overflow:visible}
  .kb-split-head{position:static}
  .kb-autosave > span:last-child{display:none}
}
@media (prefers-reduced-motion:reduce){
  .kb-editeseg button,.kb-autosave-track,.kb-autosave-thumb{transition:none}
}

/* ---- PDF 内文搜索、HTML 沙箱预览、Office 本地预览 ---- */
.kb-pdfbody{display:flex;align-items:stretch;min-height:0;flex:1}
.kb-pdfpages{flex:1;min-width:0}
.kb-pdftextstate{color:#9A7239;font-size:11px}
.kb-pdfsearch{display:flex;align-items:center;gap:7px;flex-wrap:wrap;padding:9px 22px;border-bottom:1px solid #E6E0D6;background:#FFFFFF}
.kb-pdfsearchfield{display:flex;align-items:center;gap:7px;flex:1;min-width:190px;max-width:420px;height:34px;padding:0 12px;border:1px solid #DDD7CD;border-radius:999px;background:#FBFAF7;color:#8E877C;transition:border-color .15s,background-color .15s,box-shadow .15s}
.kb-pdfsearchfield:focus-within{border-color:#B38F5D;background:#FFFFFF;box-shadow:0 0 0 3px rgba(179,143,93,.14)}
.kb-pdfsearchfield input{flex:1;min-width:0;height:30px;border:0;padding:0;outline:none;background:transparent;color:#282621;font-size:12px}
.kb-pdfsearchfield input::placeholder{color:#AAA398}
.kb-pdfmatchcount{font-family:var(--kb-mono);font-size:10px;color:#8C6A3A;white-space:nowrap}
.kb-pdfsearchnav{width:30px;height:30px;display:inline-flex;align-items:center;justify-content:center;border:1px solid #E0D9CD;border-radius:50%;background:#FFFFFF;color:#514B43;font-size:13px;line-height:1}
.kb-pdfsearchnav:hover:not(:disabled){background:#F7F4EF;border-color:#CEC5B7;color:#1F1E1B}
.kb-pdfsearchnav:disabled{opacity:.38;cursor:default}
.kb-pdftexttoggle{display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 12px;border:1px solid #E0D9CD;border-radius:999px;background:#FFFFFF;color:#5D574E;font-size:11px;white-space:nowrap}
.kb-pdftexttoggle:hover:not(:disabled){background:#F7F4EF;color:#1F1E1B}
.kb-pdftexttoggle.is-on{background:#2B2925;border-color:#2B2925;color:#FFFFFF}
.kb-pdftexttoggle:disabled{opacity:.45;cursor:default}
.kb-pdftext{flex:0 0 320px;min-width:0;display:flex;flex-direction:column;max-height:100%;border-right:1px solid #E6E0D6;background:#FDFBF7;overflow:hidden}
.kb-pdftexthead{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 16px;border-bottom:1px solid #EDE7DC;color:#38342E;font-size:12px}
.kb-pdftexthead span{font-size:10px;color:#8F887D;white-space:nowrap}
.kb-pdftextpages{flex:1;min-height:0;overflow-y:auto;padding:6px 10px 18px}
.kb-pdftextpage{margin:6px 0;padding:10px 12px;border:1px solid transparent;border-radius:12px;background:#FFFFFF;transition:border-color .15s,background-color .15s}
.kb-pdftextpage.is-current{border-color:#DCC9A9;background:#FCF7EE}
.kb-pdftextpageno{padding-bottom:6px;margin-bottom:6px;border-bottom:1px dashed #ECE5DA;color:#9A7239;font-size:10px;letter-spacing:.08em;font-family:var(--kb-mono)}
.kb-pdftextpage pre{margin:0;white-space:pre-wrap;word-break:break-word;font:12px/1.75 var(--kb-sans);color:#4A453D;font-family:var(--kb-sans)}
.kb-pdftextpage .kb-mark{padding:1px 2px;border-radius:3px;background:#F3E3BB;color:#3B2D16}
.kb-pdftextnone{color:#9B9489;font-size:11px}
.kb-pdftextempty{display:flex;flex-direction:column;align-items:center;gap:10px;padding:28px 14px;color:#8C857A;font-size:12px;line-height:1.7;text-align:center}
.kb-pdftextempty .kb-spinner{width:18px;height:18px;border-width:2px}

.kb-htmlview{display:flex;flex-direction:column;gap:10px;width:100%;min-height:0}
.kb-htmlbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:8px 10px 8px 16px;border:1px solid #E6E0D6;border-radius:16px;background:#FFFFFF}
.kb-htmlnote{display:inline-flex;align-items:center;gap:7px;flex:1;min-width:220px;color:#7A7368;font-size:11px;line-height:1.6}
.kb-htmlnote svg{color:#9A7239;flex-shrink:0}
.kb-htmlseg{display:inline-flex;align-items:center;gap:2px;padding:2px;border:1px solid #E3DCD1;border-radius:999px;background:#F8F5EF}
.kb-htmlseg button{height:26px;padding:0 14px;border-radius:999px;color:#6A645A;font-size:11px;line-height:1;transition:background-color .15s,color .15s,box-shadow .15s}
.kb-htmlseg button.is-on{background:#FFFFFF;color:#1F1E1B;font-weight:600;box-shadow:0 1px 3px rgba(45,35,20,.13)}
.kb-html-frame{width:100%;flex:1;height:calc(100vh - 292px);min-height:520px;border:1px solid #E4DED4;border-radius:18px;background:#FFFFFF;box-shadow:0 12px 34px rgba(50,40,26,.06)}

.kb-office{display:flex;flex-direction:column;gap:12px;width:100%;max-width:1100px;margin:0 auto;padding-bottom:28px;min-width:0}
.kb-office-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:9px 12px 9px 14px;border:1px solid #E6E0D6;border-radius:16px;background:#FFFFFF}
.kb-office-id{display:inline-flex;align-items:center;gap:9px;flex-wrap:wrap;color:#7C756A;font-size:11.5px;line-height:1.5}
.kb-office-pill{display:inline-flex;align-items:center;height:22px;padding:0 9px;border-radius:999px;background:#ECE4F5;color:#5D4478;font-family:var(--kb-mono);font-size:10px;font-weight:700;letter-spacing:.08em}
.kb-office-copy{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 13px;border:1px solid #E0D9CD;border-radius:999px;background:#FFFFFF;color:#514B43;font-size:11px;white-space:nowrap}
.kb-office-copy:hover{background:#F7F4EF;border-color:#CEC5B7;color:#1F1E1B}
.kb-office-tabs{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
.kb-office-tab{height:30px;padding:0 14px;border:1px solid #E3DCD1;border-radius:999px;background:#FFFFFF;color:#6A645A;font-size:11.5px;line-height:1}
.kb-office-tab:hover{background:#F7F4EF;color:#1F1E1B}
.kb-office-tab.is-on{background:#2B2925;border-color:#2B2925;color:#FFFFFF;font-weight:600}
.kb-office-paper{min-width:0;padding:34px 40px 48px;border:1px solid #E6E0D6;border-radius:20px;background:#FFFFFF;box-shadow:0 12px 34px rgba(50,40,26,.06);color:#2D2A25}
.kb-office-doc{max-width:800px;margin:0 auto;font:14.5px/1.85 var(--kb-sans);overflow-wrap:anywhere}
.kb-office-doc .kb-office-title{margin:0 0 20px;font-size:29px;line-height:1.3;font-weight:700;letter-spacing:-.01em;color:#1E1C18}
.kb-office-doc .kb-office-h{margin:24px 0 9px;font-weight:700;line-height:1.4;color:#1E1C18}
.kb-office-doc h1.kb-office-h{font-size:23px}
.kb-office-doc h2.kb-office-h{font-size:20px}
.kb-office-doc h3.kb-office-h{font-size:17px}
.kb-office-doc h4.kb-office-h{font-size:15px}
.kb-office-doc .kb-office-p{margin:0 0 9px;min-height:1em}
.kb-office-bullet{display:inline-block;margin-right:7px;color:#9A7239}
.kb-office-li{padding-left:4px}
.kb-office-img{display:block;max-width:100%;height:auto;margin:10px 0;border-radius:8px}
.kb-office-imgmissing{color:#A09A90;font-size:11px}
.kb-office-cut{margin:10px 0 0;color:#8D867B;font-size:11px;line-height:1.6}
.kb-office-tablewrap{max-width:100%;overflow:auto;margin:12px 0;border:1px solid #E6E0D6;border-radius:12px;background:#FFFFFF}
.kb-office-table{border-collapse:collapse;width:100%;font-size:12.5px;line-height:1.65}
.kb-office-table td,.kb-office-table th{padding:8px 11px;border-right:1px solid #EEE9E0;border-bottom:1px solid #EEE9E0;text-align:left;vertical-align:top;min-width:64px}
.kb-office-table td p{margin:0 0 4px}
.kb-office-table td p:last-child{margin-bottom:0}
.kb-office-table tr:last-child td{border-bottom:0}
.kb-office-table td:last-child,.kb-office-table th:last-child{border-right:0}
.kb-office-sheet{border-collapse:separate;border-spacing:0;font-size:12px}
.kb-office-sheet th,.kb-office-sheet td{padding:6px 10px;border-right:1px solid #EEE9E0;border-bottom:1px solid #EEE9E0;white-space:pre-wrap;vertical-align:top;min-width:70px}
.kb-office-sheet thead th{position:sticky;top:0;z-index:2;background:#F8F5EF;color:#797266;font-family:var(--kb-mono);font-size:10px;font-weight:600;text-align:center}
.kb-office-sheet th.kb-office-rownum,.kb-office-sheet th.kb-office-corner{position:sticky;left:0;z-index:1;min-width:38px;width:38px;background:#F8F5EF;color:#999286;font-family:var(--kb-mono);font-size:10px;text-align:right;white-space:nowrap}
.kb-office-sheet thead th.kb-office-corner{z-index:3}
.kb-office-slides{display:flex;flex-direction:column;gap:18px}
.kb-office-slide{padding:24px 28px 28px;border:1px solid #E6E0D6;border-radius:16px;background:#FFFDF9;color:#2E2B26;box-shadow:0 6px 18px rgba(50,40,26,.045)}
.kb-office-slidehead{display:flex;align-items:center;justify-content:space-between;gap:10px;padding-bottom:11px;margin-bottom:15px;border-bottom:1px dashed #E5DED2;color:#9A7239;font-family:var(--kb-mono);font-size:10px;letter-spacing:.08em}
.kb-office-slidehead em{font-style:normal;color:#A19A8F;letter-spacing:0}
.kb-office-slide h2{margin:0 0 12px;font-size:24px;line-height:1.35;font-weight:700;color:#1E1C18}
.kb-office-slide .kb-office-p{margin:0 0 8px;font-size:13.5px;line-height:1.8;color:#4A453E}
.kb-office-slide .kb-office-table{font-size:12px}
.kb-office-slideimages{display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:12px}
.kb-office-slideimages img{display:block;max-width:100%;height:auto}
@media (max-width:1180px){
  .kb-office-paper{padding:26px 24px 38px}
  .kb-office-doc{font-size:14px}
  .kb-pdftext{flex-basis:280px}
  .kb-pdftextpages{padding:6px 8px 14px}
}
@media (max-width:860px){
  .kb-office-paper{padding:20px 16px 30px;border-radius:16px}
  .kb-office-slide{padding:18px 16px 22px}
  .kb-office-slide h2{font-size:20px}
  .kb-pdfbody{flex-direction:column}
  .kb-pdftext{flex:0 0 auto;max-height:42vh;border-right:0;border-bottom:1px solid #E6E0D6}
  .kb-html-frame{height:70vh;min-height:420px}
}

/* ---- search suggestions, match mode banners & synonym settings ---- */
.kb-search-banner{display:flex;align-items:flex-start;gap:8px;margin:4px 6px 10px;padding:10px 12px;border:1px solid #E7D8BF;border-radius:12px;background:#FBF5E9;color:#6C522E;font-size:11.5px;line-height:1.65}
.kb-search-banner svg{flex:none;margin-top:2px;color:#9A7239}
.kb-search-banner.is-similarity{border-color:#D6E3D7;background:#F2F7F2;color:#405F48}
.kb-search-banner.is-similarity svg{color:#5D7B61}
.kb-search-suggest{display:flex;flex-direction:column;flex:0 0 auto;gap:11px;max-height:min(46vh,440px);overflow-y:auto;padding:13px 22px 13px;border-bottom:1px solid #EFEAE1;background:#FDFBF7}
.kb-search-suggest-inline{max-height:none;margin:10px 16px 0;padding:11px 13px;border:1px solid #E9E1D5;border-radius:14px}
.kb-suggest-row{display:flex;align-items:flex-start;gap:10px;flex-wrap:wrap}
.kb-suggest-label{display:inline-flex;align-items:center;gap:5px;flex:0 0 76px;padding-top:6px;color:#8D8373;font-size:11px;line-height:1.4}
.kb-suggest-label svg{color:#9A7239;flex-shrink:0}
.kb-suggest-chips{display:flex;flex-wrap:wrap;gap:6px;flex:1;min-width:0}
.kb-suggest-chip,.kb-suggest-tag,.kb-suggest-doc{display:inline-flex;align-items:center;gap:5px;min-height:28px;max-width:100%;padding:3px 11px;border:1px solid #E6DED1;border-radius:999px;background:#FFFFFF;color:#514B42;font-size:11.5px;line-height:1.4;text-align:left;transition:background-color .12s,border-color .12s,color .12s}
.kb-suggest-chip:hover,.kb-suggest-tag:hover,.kb-suggest-doc:hover{background:#F8F3EA;border-color:#D5C6B0;color:#26231E}
.kb-suggest-tag em{font-style:normal;color:#9B9283;font-size:10px;font-family:var(--kb-mono)}
.kb-suggest-doc .kb-kind{flex-shrink:0}
.kb-suggest-doc > span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:210px}
.kb-suggest-clear{align-self:center;height:26px;padding:0 8px;border-radius:999px;color:#958B7B;font-size:10.5px}
.kb-suggest-clear:hover{background:#F2ECE2;color:#6B4D28}
.kb-synonym-card{background:#FFFFFF}
.kb-synonym-hint{margin:8px 0 10px;color:#7D7467;font-size:11.5px;line-height:1.7}
.kb-synonym-hint code{padding:1px 5px;border-radius:5px;background:#F4EFE7;color:#674C28;font:11px/1.6 var(--kb-mono)}
.kb-synonym-input{display:block;width:100%;min-height:124px;box-sizing:border-box;padding:10px 12px;border:1px solid #DDD7CD;border-radius:14px;background:#FBFAF7;color:#2D2A25;font:12px/1.75 var(--kb-mono);resize:vertical;outline:none;transition:border-color .15s,background-color .15s,box-shadow .15s}
.kb-synonym-input:hover{border-color:#CFC8BB;background:#FFFFFF}
.kb-synonym-input:focus{border-color:#B38F5D;background:#FFFFFF;box-shadow:0 0 0 3px rgba(179,143,93,.14)}
.kb-synonym-input:disabled{opacity:.6;cursor:default}
.kb-synonym-msg{display:flex;align-items:center;gap:6px;margin-top:8px;color:#426648;font-size:11.5px;line-height:1.6}
@media (max-width:860px){
  .kb-search-suggest{padding:10px 14px 6px}
  .kb-suggest-label{flex-basis:100%;padding-top:0}
  .kb-suggest-chips{flex-basis:100%}
  .kb-suggest-doc > span:last-child{max-width:160px}
}
/* ---- file management pro: drag, batch selection & import progress ---- */
.kb-tree{position:relative;border-radius:14px;transition:background-color .15s,box-shadow .15s}
.kb-tree.is-drop-root{background:#FFFDF8;box-shadow:inset 0 0 0 1.5px #B38F5D}
.kb-tree-rowwrap{border-radius:12px;transition:background-color .13s,box-shadow .13s,opacity .13s}
.kb-tree-rowwrap > .kb-tree-row{background:transparent;box-shadow:none}
.kb-tree-rowwrap.is-drop{background:#F4EDE1;box-shadow:inset 0 0 0 1.5px #B38F5D}
.kb-tree.is-drop-root .kb-tree-rowwrap.is-drop{box-shadow:inset 0 0 0 1.5px #B38F5D}
.kb-tree-rowwrap.is-drop > .kb-tree-row{color:#1F1E1B}
.kb-tree-rowwrap.is-dragging{opacity:.45}
.kb-tree-rowwrap.is-selected{background:#F6EFE3}
.kb-tree-rowwrap.is-selected > .kb-tree-row{background:transparent}
.kb-tree-rowwrap.is-selecting > .kb-tree-row{padding-right:8px}
.kb-tree-check{appearance:auto;-webkit-appearance:checkbox;flex:0 0 auto;width:15px;height:15px;margin:0 3px 0 8px;accent-color:#9A7239;cursor:pointer}
.kb-tree-check:focus-visible{outline:2px solid #B38F5D;outline-offset:2px;border-radius:4px}
.kb-tree-rowwrap[draggable="true"] > .kb-tree-row{cursor:grab}
.kb-tree-rowwrap[draggable="true"]:active > .kb-tree-row{cursor:grabbing}
.kb-batchbar{display:flex;flex-direction:column;gap:8px;padding:10px;margin-bottom:6px;border:1px solid #E6D8C2;border-radius:14px;background:#FBF7F0}
.kb-batchbar-info{display:flex;align-items:center;gap:6px;padding:0 2px;color:#5D574E;font-size:11.5px;line-height:1.5}
.kb-batchbar-info > svg{color:#9A7239;flex:0 0 auto}
.kb-batchbar-info b{margin:0 2px;color:#9A7239;font-family:var(--kb-mono);font-size:12.5px}
.kb-batchbar-actions{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
.kb-batchbar-actions .kb-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:27px;margin:0;padding:0 11px;border-radius:999px;font-size:11px;line-height:1}
.kb-batchbar-actions .kb-btn svg{flex:0 0 auto}
.kb-batchbar-actions .kb-btn:disabled{opacity:.42;cursor:not-allowed}
.kb-batch-list{list-style:none;margin:0 0 13px;padding:5px;max-height:188px;overflow:auto;border:1px solid #ECE6DC;border-radius:14px;background:#FBFAF7}
.kb-batch-list li{display:flex;align-items:center;gap:8px;min-width:0;padding:7px 8px;border-radius:9px;font-size:12px}
.kb-batch-list li + li{border-top:1px solid #F0EBE2;border-radius:0 0 9px 9px}
.kb-batch-ico{display:inline-flex;align-items:center;flex:0 0 auto;color:#9A7239}
.kb-batch-name{flex:0 1 auto;max-width:46%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#2C2924;font-weight:600}
.kb-batch-path{flex:1 1 0;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:right;color:#8C857A;font-family:var(--kb-mono);font-size:10px}
.kb-import-progress{margin:0 0 12px;padding:11px 13px;border:1px solid #E6D8C2;border-radius:14px;background:#FBF8F2}
.kb-import-progress-head{display:flex;align-items:center;justify-content:space-between;gap:12px;color:#413C34;font-size:11.5px;line-height:1.6}
.kb-import-progress-head > span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kb-import-progress-head > b{flex:0 0 auto;color:#9A7239;font-family:var(--kb-mono);font-size:11px}
.kb-import-progress-track{height:5px;margin:8px 0 6px;overflow:hidden;border-radius:999px;background:#EDE5D8}
.kb-import-progress-track > span{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#C4A06B,#9A7239);transition:width .2s ease}
.kb-import-progress-meta{color:#8C857A;font-size:10.5px;line-height:1.6}
@media (max-width:620px){
  .kb-batchbar-actions .kb-btn{flex:1 1 auto}
  .kb-batch-name{max-width:38%}
}
/* ---- classification pro: rule builder, collection ordering/export & batch tags ---- */
.kb-collection-navitem{display:flex;align-items:center;gap:0;border-radius:12px}
.kb-collection-navitem > .kb-collection-row{flex:1;min-width:0;padding:9px 4px 9px 10px;gap:6px}
.kb-collection-rowmain b{display:inline-flex;align-items:center;gap:4px;max-width:100%}
.kb-collection-rowmain b svg{color:#9A7239;flex:0 0 auto}
.kb-collection-manage{display:flex;align-items:center;gap:0;flex:0 0 auto;padding-right:5px}
.kb-collection-mini{display:inline-flex;align-items:center;justify-content:center;width:20px;height:22px;border-radius:999px;color:#958D81;opacity:.55;transition:background-color .12s,color .12s,opacity .12s}
.kb-collection-navitem:hover .kb-collection-mini,.kb-collection-navitem:focus-within .kb-collection-mini{opacity:1}
.kb-collection-mini:hover:not(:disabled){background:#EDE6DB;color:#5E4A2D}
.kb-collection-mini:focus-visible{outline:2px solid #B38F5D;outline-offset:1px;opacity:1}
.kb-collection-mini:disabled{opacity:.22;cursor:default}
.kb-collection-navitem.is-pinned > .kb-collection-row .kb-collection-rowmain b{color:#5F4621}
.kb-collection-export{display:flex;align-items:center;gap:5px;flex-wrap:wrap;padding:3px 4px 3px 10px;border:1px solid #EAE1D4;border-radius:999px;background:#FBF8F2}
.kb-collection-export-label{display:inline-flex;align-items:center;gap:4px;font-size:10.5px;color:#8A7A63;white-space:nowrap}
.kb-collection-export .kb-btn{height:27px!important;padding:0 10px!important;font-size:10.5px!important;border-radius:999px!important;margin:0!important}
.kb-collection-export-note{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-top:12px;padding:9px 12px;border:1px solid #DCE6DC;border-radius:12px;background:#F2F7F2;color:#3E5A45;font-size:11px;line-height:1.6}
.kb-collection-export-note > svg{flex:0 0 auto;color:#6A8E72}
.kb-collection-export-note code{font-family:var(--kb-mono);font-size:10px;padding:2px 6px;border-radius:6px;background:rgba(255,255,255,.7);color:#38503E;word-break:break-all}
.kb-collection-export-note .kb-btn{margin:0;height:25px;padding:0 9px;font-size:10.5px}
.kb-collection-export-note.is-error{border-color:rgba(176,80,58,.25);background:#FCF1ED;color:#8A4334}
.kb-collection-export-note.is-error > svg{color:#A85B47}
.kb-collection-summary{margin-top:10px;padding:8px 11px;border-radius:10px;background:#F8F5EF;color:#7B7264;font-size:10.5px;line-height:1.7;word-break:break-word}
.kb-rulechip.is-group{border-color:#E2D4BC;background:#F6EFE2;color:#58482E}
.kb-rulechip.is-pinned{border-color:#E2D0AE;background:#FBF2E2;color:#7A5827}
.kb-rulechip.is-pinned svg{color:#9A7239}
.kb-modal-rule{width:min(620px,100%)}
.kb-rule-builder{display:flex;flex-direction:column;gap:8px;margin:2px 0 12px;padding:10px;border:1px solid #ECE5DA;border-radius:14px;background:#FBF9F5}
.kb-rule-group{display:flex;flex-direction:column;gap:8px;min-width:0;padding:10px;border:1px solid #E7DED1;border-radius:12px;background:#FFFFFF}
.kb-rule-group.is-or{border-color:#E3D2BE;background:#FDFAF5}
.kb-rule-group-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.kb-rule-op{display:inline-flex;gap:2px;padding:2px;border:1px solid #E7E1D7;border-radius:999px;background:#F7F4EE}
.kb-rule-op button{height:25px;padding:0 10px;border-radius:999px;font-size:10.5px;color:#7C7469;transition:background-color .12s,color .12s}
.kb-rule-op button:hover:not(.is-on){color:#3D3831}
.kb-rule-op button.is-on{background:#2E2B26;color:#FFFFFF;box-shadow:0 2px 6px rgba(30,25,18,.16)}
.kb-rule-join{font-size:10px;color:#978F83;line-height:1.5}
.kb-rule-remove-group{display:inline-flex;align-items:center;gap:3px;margin-left:auto;height:24px;padding:0 8px;border-radius:999px;color:#9A5A47;font-size:10.5px}
.kb-rule-remove-group:hover{background:#F7E9E3;color:#7F3E2C}
.kb-rule-children{display:flex;flex-direction:column;gap:7px;min-width:0}
.kb-rule-cond{display:flex;flex-direction:column;gap:7px;min-width:0;padding:9px 10px;border:1px solid #EEE8DF;border-radius:11px;background:#FBFAF7}
.kb-rule-cond-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
.kb-rule-fieldtabs{display:flex;flex-wrap:wrap;gap:3px}
.kb-rule-fieldtabs button{height:24px;padding:0 9px;border-radius:999px;font-size:10.5px;color:#7B7368;background:transparent;transition:background-color .12s,color .12s}
.kb-rule-fieldtabs button:hover:not(.is-on){background:#F1ECE4}
.kb-rule-fieldtabs button.is-on{background:#F0E8DB;color:#5B4526;font-weight:600}
.kb-rule-remove{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:24px;height:24px;border-radius:999px;color:#9B8F80}
.kb-rule-remove:hover:not(:disabled){background:#F6E8E2;color:#97472F}
.kb-rule-value{display:flex;flex-direction:column;gap:5px;min-width:0}
.kb-rule-input{width:100%;height:36px;padding:0 12px;border:1px solid #DDD7CD;border-radius:10px;background:#FFFFFF;color:#282621;font-size:12px;line-height:normal;outline:none;transition:border-color .15s,box-shadow .15s}
.kb-rule-input:focus{border-color:#B38F5D;box-shadow:0 0 0 3px rgba(179,143,93,.14)}
.kb-rule-kindchips{display:flex;flex-wrap:wrap;gap:5px}
.kb-rule-kindchips button{height:26px;padding:0 10px;border:1px solid #E5DED3;border-radius:999px;background:#FFFFFF;color:#756D61;font-size:10.5px;line-height:1}
.kb-rule-kindchips button:hover:not(.is-on){background:#F7F4EE}
.kb-rule-kindchips button.is-on{border-color:#C9B28C;background:#F7EFE2;color:#5B431F;font-weight:600}
.kb-rule-hint{font-size:10px;color:#978F83;line-height:1.5}
.kb-rule-value .kb-field{margin:0}
.kb-rule-value .kb-field > span{font-size:10px;color:#8B8377;margin-bottom:-2px}
.kb-rule-empty{padding:9px 10px;border:1px dashed #DDD4C6;border-radius:10px;color:#948B7E;font-size:10.5px;line-height:1.6;background:#FBFAF7}
.kb-rule-addrow{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:1px}
.kb-rule-addrow .kb-btn{height:27px!important;margin:0!important;padding:0 10px!important;font-size:10.5px!important;display:inline-flex;align-items:center;gap:4px}
.kb-rule-limit{margin-left:auto;font-family:var(--kb-mono);font-size:9.5px;color:#9A9287;white-space:nowrap}
.kb-batch-tag{display:flex;flex-direction:column;gap:12px}
.kb-batch-selection{display:flex;flex-direction:column;gap:7px}
.kb-bt-files{display:flex;flex-direction:column;gap:0;max-height:150px;overflow:auto;border:1px solid #ECE6DC;border-radius:12px;background:#FBFAF7;padding:4px 9px}
.kb-bt-file{display:flex;align-items:center;gap:7px;min-width:0;padding:6px 2px;font-size:11.5px}
.kb-bt-file + .kb-bt-file{border-top:1px solid #F0EBE2}
.kb-bt-ico{display:inline-flex;flex:0 0 auto;color:#9A7239}
.kb-bt-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#35312B;font-family:var(--kb-mono);font-size:10.5px}
.kb-bt-more{padding:5px 2px 3px;color:#958D82;font-size:10.5px;text-align:center}
.kb-batch-section{display:flex;flex-direction:column;gap:8px;padding:13px 14px;border:1px solid #ECE5DA;border-radius:14px;background:#FCFBF8}
.kb-batch-section h3{margin:0;font-size:12.5px;font-weight:600;color:#2D2A25;line-height:1.4}
.kb-batch-hint{margin:0;font-size:10.5px;line-height:1.75;color:#817A6F}
.kb-batch-hint code{font-family:var(--kb-mono);font-size:9.5px;padding:1px 5px;border-radius:5px;background:#F2EEE7;color:#6B5A42}
.kb-batch-two{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.kb-batch-two .kb-field{margin:0}
.kb-batch-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.kb-batch-actions .kb-btn{margin:0;height:33px;padding:0 14px;border-radius:999px;display:inline-flex;align-items:center;gap:5px;font-size:11.5px}
.kb-batch-hint-inline{flex:1;min-width:160px;font-size:10px;line-height:1.6;color:#958D82}
.kb-batch-result{padding:9px 11px;border:1px solid #E5DCCF;border-radius:10px;background:#FBF7F0;font-size:10.5px;line-height:1.7;color:#6E665B}
.kb-batch-result b{font-family:var(--kb-mono);color:#7A5A2D;font-weight:600}
.kb-batch-fail{list-style:none;margin:5px 0 0;padding:0;color:#8E5646;font-size:10.5px;line-height:1.7}
.kb-batch-fail li{padding-left:9px;position:relative}
.kb-batch-fail li::before{content:'';position:absolute;left:0;top:.7em;width:3px;height:3px;border-radius:50%;background:#B07B68}
.kb-batch-footnote{flex:1;min-width:140px;color:#958D82;font-size:10px;line-height:1.5}
@media (max-width:620px){
  .kb-batch-two{grid-template-columns:1fr}
  .kb-collection-top{gap:10px}
  .kb-collection-actions{width:100%;justify-content:flex-start}
  .kb-collection-export{flex:1 1 auto}
  .kb-rule-limit{margin-left:0;width:100%}
  .kb-rule-group{padding:8px}
  .kb-rule-cond{padding:8px}
}
@media (hover:none){
  .kb-collection-mini{opacity:1}
}
@media (prefers-reduced-motion:reduce){
  .kb-tree,.kb-tree-rowwrap,.kb-import-progress-track > span,.kb-collection-mini,.kb-rule-op button,.kb-rule-fieldtabs button,.kb-rule-input{transition:none}
}
/* ---- editor pro: markdown toolbar, table dialog, large file & draft queue ---- */
.kb-md-toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:3px;padding:7px 14px;border-bottom:1px solid #ECE6DB;background:#FCFBF8}
.kb-md-toolbar .kb-md-tool{display:inline-flex;align-items:center;justify-content:center;height:28px;min-width:29px;padding:0 8px;border:1px solid transparent;border-radius:8px;background:transparent;color:#5E584F;font-size:11.5px;font-weight:600;line-height:1;white-space:nowrap;transition:background .14s ease,color .14s ease,border-color .14s ease}
.kb-md-toolbar .kb-md-tool:hover:not(:disabled){background:#F1ECE3;border-color:#E5DCCD;color:#241F18}
.kb-md-toolbar .kb-md-tool:focus-visible{outline:2px solid #B38F5D;outline-offset:1px}
.kb-md-toolbar .kb-md-tool:disabled{opacity:.42;cursor:default}
.kb-md-toolbar .kb-md-tool svg{flex:0 0 auto}
.kb-md-toolbar .kb-md-tool-sep{width:1px;height:16px;margin:0 4px;background:#E6DFD3}
.kb-md-toolbar .kb-md-tool-table{padding:0 11px;border-color:#E4D6BF;background:#FBF6ED;color:#6B4D21}
.kb-md-toolbar .kb-md-tool-table:hover:not(:disabled){background:#F6ECD9;border-color:#D4BC93}
.kb-overlay-table{align-items:center;padding:20px}
.kb-modal-table{width:min(980px,100%);max-height:92vh;border-radius:22px}
.kb-table-editor{display:flex;flex-direction:column;gap:11px}
.kb-table-hint{margin:0;color:#817A6F;font-size:11px;line-height:1.7}
.kb-table-scroll{overflow:auto;border:1px solid #E5DED2;border-radius:14px;background:#FFFFFF;max-height:52vh}
.kb-table-grid{border-collapse:separate;border-spacing:0;width:100%;min-width:560px}
.kb-table-grid th,.kb-table-grid td{padding:5px;border-right:1px solid #F0EBE1;border-bottom:1px solid #F0EBE1;vertical-align:middle;background:#FFFFFF}
.kb-table-grid th:last-child,.kb-table-grid td:last-child{border-right:0}
.kb-table-grid tr:last-child td,.kb-table-grid tr:last-child th{border-bottom:0}
.kb-table-grid thead th{position:sticky;top:0;z-index:2;background:#FAF7F1;padding:8px 6px;text-align:center;color:#7A7267;font-size:10.5px;font-weight:600}
.kb-table-grid .kb-table-rowhead{position:sticky;left:0;z-index:1;min-width:88px;max-width:120px;background:#FBF9F4;color:#80786C;font-size:10.5px;font-weight:500;text-align:left;padding:6px 9px}
.kb-table-grid thead .kb-table-rowhead{z-index:3}
.kb-table-rowhead > span{display:block;white-space:nowrap}
.kb-table-rowhead .kb-table-mini{margin-top:3px}
.kb-table-grid .kb-table-colhead{display:flex;flex-direction:column;align-items:center;gap:5px}
.kb-table-coltools{display:flex;align-items:center;justify-content:center;gap:2px;flex-wrap:wrap}
.kb-table-grid .kb-table-mini{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:7px;color:#8E8577;background:transparent;transition:background .14s ease,color .14s ease}
.kb-table-grid .kb-table-mini:hover:not(:disabled){background:#F0E8DA;color:#6B4D21}
.kb-table-grid .kb-table-mini:disabled{opacity:.32;cursor:default}
.kb-table-grid .kb-table-mini.is-on{background:#F4EDE1;color:#8A6229}
.kb-table-grid .kb-table-cell{width:100%;min-width:104px;height:32px;border:1px solid transparent;border-radius:8px;padding:0 8px;background:#FFFFFF;color:#2D2A25;font-size:12px;line-height:1.4;outline:none;transition:border-color .14s ease,background .14s ease,box-shadow .14s ease}
.kb-table-grid .kb-table-cell:hover{border-color:#E6DFD3;background:#FDFCFA}
.kb-table-grid .kb-table-cell:focus{border-color:#B38F5D;background:#FFFFFF;box-shadow:0 0 0 3px rgba(179,143,93,.14)}
.kb-table-grid tr.is-header .kb-table-cell{font-weight:600;color:#2A2620;background:#FDFBF7}
.kb-table-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.kb-table-actions .kb-btn{margin:0;height:30px;padding:0 12px;border-radius:999px;display:inline-flex;align-items:center;gap:5px;font-size:11px}
.kb-table-source{border:1px solid #ECE5DA;border-radius:11px;background:#FCFBF8;padding:8px 11px;font-size:11px;color:#776F63}
.kb-table-source summary{cursor:pointer;font-weight:600;color:#665E53;list-style:none}
.kb-table-source summary::-webkit-details-marker{display:none}
.kb-table-source summary::before{content:'▸';display:inline-block;margin-right:6px;color:#9A7239;transition:transform .14s ease}
.kb-table-source[open] summary::before{transform:rotate(90deg)}
.kb-table-source pre{margin:8px 0 0;padding:9px 10px;border-radius:8px;background:#F5F1E9;color:#4A443B;font-family:var(--kb-mono);font-size:10.5px;line-height:1.65;white-space:pre;overflow:auto;max-height:160px}
.kb-largefile{display:flex;flex-direction:column;min-height:0;height:100%;background:#FFFFFF}
.kb-large-bar{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px;padding:11px 18px;border-bottom:1px solid #ECE6DB;background:#FCFBF8}
.kb-large-title{font-weight:600;color:#2E2B25;font-size:13px}
.kb-large-badge{display:inline-flex;align-items:center;height:22px;padding:0 9px;border:1px solid #E5D8C1;border-radius:999px;background:#FBF5EA;color:#7A5A2D;font-size:10px;font-weight:600;white-space:nowrap}
.kb-large-meta{color:#8B8377;font-size:10.5px;font-family:var(--kb-mono)}
.kb-large-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-left:auto}
.kb-large-actions .kb-btn{margin:0;height:28px;padding:0 11px;border-radius:999px;display:inline-flex;align-items:center;gap:5px;font-size:10.5px}
.kb-large-note{margin:0;padding:9px 18px;color:#817A6F;font-size:10.5px;line-height:1.7;background:#FCFBF8;border-bottom:1px solid #F0EBE2}
.kb-large-text{flex:1;min-height:0;overflow:auto;margin:0;padding:16px 20px 22px;background:#FFFFFF;color:#2C2A25;font-family:var(--kb-mono);font-size:12px;line-height:1.75;white-space:pre;tab-size:2}
.kb-large-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 18px;border-top:1px solid #ECE6DB;background:#FCFBF8;color:#8B8377;font-size:10.5px}
.kb-large-status{display:inline-flex;align-items:center;gap:6px;color:#6E665B}
.kb-draft-modal{width:min(680px,100%)}
.kb-draft-note{margin:0 0 12px;color:#776F63;font-size:11px;line-height:1.75}
.kb-draft-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:150px;padding:22px;border:1px dashed #DDD4C6;border-radius:14px;background:#FCFBF8;color:#948B7E;font-size:12px;text-align:center}
.kb-draft-empty-title{font-weight:600;color:#5B544A;font-size:13px}
.kb-draft-list{display:flex;flex-direction:column;gap:8px;margin:0;padding:0;list-style:none}
.kb-draft-item{display:flex;align-items:flex-start;gap:11px;padding:11px 12px;border:1px solid #ECE5DA;border-radius:14px;background:#FFFFFF}
.kb-draft-item.is-blocked{border-color:#E5C9BF;background:#FDF9F7}
.kb-draft-item.is-paused{border-color:#E6D5B8;background:#FDFAF4}
.kb-draft-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
.kb-draft-title{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:12.5px;font-weight:600;color:#2D2A25}
.kb-draft-state{display:inline-flex;align-items:center;height:20px;padding:0 8px;border-radius:999px;background:#F4EDE1;color:#7A5A2D;font-size:9.5px;font-weight:600;letter-spacing:.02em}
.kb-draft-item.is-blocked .kb-draft-state{background:#F3DFD8;color:#8C4334}
.kb-draft-item.is-paused .kb-draft-state{background:#F1E5CF;color:#7C5E30}
.kb-draft-meta{color:#8B8377;font-size:10.5px;line-height:1.6}
.kb-draft-path{font-family:var(--kb-mono);font-size:10px;color:#746C60;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kb-draft-error{margin-top:2px;padding:6px 9px;border-radius:8px;background:rgba(156,70,55,.07);color:#8C4334;font-size:10.5px;line-height:1.6;word-break:break-word}
.kb-draft-actions{display:flex;align-items:center;justify-content:flex-end;gap:5px;flex-wrap:wrap;max-width:230px}
.kb-draft-actions .kb-btn{margin:0;height:27px;padding:0 10px;border-radius:999px;font-size:10.5px;display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
.kb-draft-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.kb-draft-summary{color:#817A6F;font-size:10.5px;line-height:1.6}
.kb-draft-summary b{font-family:var(--kb-mono);color:#6B4D21;font-weight:600}
.kb-draft-foot-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
@media (max-width:760px){
  .kb-large-actions{margin-left:0;width:100%}
  .kb-draft-item{flex-direction:column}
  .kb-draft-actions{max-width:none;justify-content:flex-start}
  .kb-modal-table{max-height:94vh}
  .kb-table-grid{min-width:500px}
}
@media (prefers-reduced-motion:reduce){
  .kb-md-toolbar .kb-md-tool,.kb-table-grid .kb-table-mini,.kb-table-grid .kb-table-cell,.kb-table-source summary::before{transition:none}
}
/* ---- export, print & external open ---- */
.kb-export-wrap{position:relative;display:inline-flex;align-items:center}
.kb-export-trigger{gap:5px!important}
.kb-export-caret{display:inline-flex;align-items:center;transition:transform .16s ease}
.kb-export-caret.is-open{transform:rotate(180deg)}
.kb-export-menu{position:absolute;right:0;top:calc(100% + 8px);z-index:90;display:flex;flex-direction:column;gap:2px;width:300px;padding:7px;border:1px solid #E3DCD1;border-radius:16px;background:#FFFFFF;box-shadow:0 16px 40px rgba(40,32,20,.16),0 2px 6px rgba(40,32,20,.06);animation:kb-combo-in .13s ease-out}
.kb-export-item{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;min-height:48px;padding:8px 10px;border-radius:11px;text-align:left;color:#2C2924;transition:background-color .12s ease}
.kb-export-item:hover:not(:disabled),.kb-export-item:focus-visible{background:#F7F4EF;outline:none}
.kb-export-item:disabled{opacity:.5;cursor:default}
.kb-export-item-main{display:flex;flex-direction:column;gap:2px;min-width:0}
.kb-export-item-main b{font-size:12.5px;font-weight:600;line-height:1.4}
.kb-export-item-main small{color:#8B8377;font-size:10.5px;line-height:1.45}
.kb-export-ext{flex:0 0 auto;padding:2px 7px;border-radius:999px;background:#F4EDE1;color:#7A5A2D;font-family:var(--kb-mono);font-size:9.5px;line-height:1.5}
@media (max-width:760px){
  .kb-export-menu{right:auto;left:0;width:min(300px,calc(100vw - 40px))}
  .kb-docbtn.kb-doc-iconlabel > span{display:none}
}
@media (prefers-reduced-motion:reduce){
  .kb-export-caret,.kb-export-menu,.kb-export-item{transition:none;animation:none}
}
/* ---- collapsible navigation, deep tree selection & roomy search suggestions ---- */
.kb-nav-head{display:flex;align-items:center;gap:4px}
.kb-nav-head .kb-nav-tabs{flex:1;min-width:0}
.kb-nav-head .kb-nav-tabs > button[role=tab]{gap:4px;padding-left:4px;padding-right:4px}
.kb-nav-collapse{flex:0 0 30px;width:30px;height:30px;display:inline-flex;align-items:center;justify-content:center;border:1px solid #E5DED3;border-radius:999px;background:#FFFFFF;color:#7E7568;transition:background-color .13s,border-color .13s,color .13s}
.kb-nav-collapse:hover{background:#F7F4EF;border-color:#D3C7B4;color:#1F1E1B}
.kb-nav-collapse svg{transform:rotate(180deg)}
.kb-nav-collapse:focus-visible,.kb-nav-expand:focus-visible{outline:2px solid #B38F5D;outline-offset:2px}
.kb-nav.is-collapsed{width:54px;flex:0 0 54px;border-right-color:#E9E5DD;background:#FBFAF7}
.kb-nav-rail{display:flex;flex-direction:column;align-items:center;gap:14px;width:100%;height:100%;padding:14px 0;box-sizing:border-box}
.kb-nav-expand{width:34px;height:34px;display:inline-flex;align-items:center;justify-content:center;border:1px solid #E5DED3;border-radius:999px;background:#FFFFFF;color:#6F675B;transition:background-color .13s,border-color .13s,color .13s}
.kb-nav-expand:hover{background:#F7F4EF;border-color:#D3C7B4;color:#1F1E1B}
.kb-nav-rail-label{writing-mode:vertical-rl;text-orientation:upright;letter-spacing:.22em;color:#8D8373;font-size:11px;line-height:1;user-select:none}
.kb-tree-check:indeterminate{accent-color:#9A7239}
@media (max-width:1180px){
  .kb-nav-head .kb-nav-tabs > button[role=tab] > svg{display:none}
}
@media (prefers-reduced-motion:reduce){
  .kb-nav-collapse,.kb-nav-expand{transition:none}
}

/* ---- AI: selection bar, prompt dialog & docbar action ---- */
.kb-docbtn.kb-doc-ai{border-color:#E3D5BE;background:#FFFDF8;color:#4C3B25;font-weight:600}
.kb-docbtn.kb-doc-ai:hover:not(:disabled){background:#FBF3E6;border-color:#CBB28C;color:#2F2313}
.kb-docbtn.kb-doc-ai svg{color:#9A7239}
.kb-ai-bar{position:absolute;z-index:40;display:flex;align-items:center;padding:5px;border:1px solid #E3DCD1;border-radius:999px;background:#FFFFFF;box-shadow:0 12px 30px rgba(40,32,20,.20),0 2px 6px rgba(40,32,20,.08);user-select:none;animation:kb-combo-in .12s ease}
.kb-ai-bar-btn{height:32px;display:inline-flex;align-items:center;gap:6px;padding:0 14px;border-radius:999px;background:#1F1E1B;color:#FFFFFF;font-size:12.5px;font-weight:600;letter-spacing:.01em;transition:background-color .14s}
.kb-ai-bar-btn:hover{background:#34322D;color:#FFFFFF}
.kb-ai-bar-btn svg{color:#EACB9B}
.kb-root .kb-modal.kb-ai-modal{width:min(760px,100%);max-height:92vh;border-radius:24px}
.kb-ai-head{padding:24px 26px 14px;align-items:flex-start}
.kb-ai-head h3{font-size:25px}
.kb-ai-sub{margin:8px 0 0;color:#7C756A;font-size:12.5px;line-height:1.65}
.kb-ai-body{display:flex;flex-direction:column;gap:16px;padding:4px 26px 20px;background:#FFFFFF}
.kb-ai-source{display:flex;gap:13px;align-items:flex-start;padding:15px 16px;border:1px solid #E9E2D7;border-radius:18px;background:linear-gradient(135deg,#FCFAF6 0%,#F7F2E9 100%)}
.kb-ai-sourceicon{width:40px;height:40px;flex:0 0 40px;display:inline-flex;align-items:center;justify-content:center;border-radius:13px;background:#1F1E1B;color:#EACB9B;box-shadow:0 4px 12px rgba(31,30,27,.16)}
.kb-ai-sourcemain{min-width:0;flex:1}
.kb-ai-kicker{font-size:10px;letter-spacing:.12em;font-weight:700;color:#9A7A4C;text-transform:uppercase;margin-bottom:3px}
.kb-ai-sourcetitle{display:block;font-size:15px;font-weight:700;color:#201F1C;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.45}
.kb-ai-sourcepath{font-family:var(--kb-mono);font-size:11px;color:#817A70;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kb-ai-sourcemeta{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;margin-top:9px;font-size:11.5px;color:#6E675D}
.kb-ai-pill{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 9px;border-radius:999px;background:#FFFFFF;border:1px solid #E2D9CB;color:#5B4A34;font-weight:600}
.kb-ai-pill.is-selection{border-color:#D9C19D;background:#FBF3E6}
.kb-ai-pill svg{color:#9A7239}
.kb-ai-warn-pill{display:inline-flex;align-items:center;height:22px;padding:0 9px;border-radius:999px;background:#FDF0E5;border:1px solid #F0D5BE;color:#8A4B20;font-weight:600}
.kb-ai-warning{display:flex;align-items:flex-start;gap:8px;padding:10px 12px;border:1px solid #F0DDBF;border-radius:13px;background:#FFFBF3;color:#74512C;font-size:12px;line-height:1.65}
.kb-ai-warning svg{flex:0 0 auto;margin-top:2px;color:#A37434}
.kb-ai-warning > div > div + div{margin-top:4px}
.kb-ai-section{display:flex;flex-direction:column;gap:9px}
.kb-ai-step{display:flex;align-items:baseline;gap:8px}
.kb-ai-step > span{font-family:var(--kb-mono);font-size:10.5px;font-weight:700;color:#A27B45;letter-spacing:.03em}
.kb-ai-step h4{margin:0;font-size:13px;font-weight:700;color:#272520;letter-spacing:.01em}
.kb-ai-step em{margin-left:auto;font-style:normal;font-size:11px;color:#948D82}
.kb-ai-presets{display:flex;flex-wrap:wrap;gap:7px}
.kb-ai-preset{height:32px;padding:0 14px;border-radius:999px;border:1px solid #E2DBD0;background:#FFFFFF;color:#5A554C;font-size:12px;font-weight:500;transition:background-color .14s,border-color .14s,color .14s,box-shadow .14s}
.kb-ai-preset:hover:not(:disabled){background:#F8F5EF;border-color:#D2C8B8;color:#221F1A}
.kb-ai-preset.is-on{background:#1F1E1B;border-color:#1F1E1B;color:#FFFFFF;box-shadow:0 3px 10px rgba(31,30,27,.15)}
.kb-ai-preset:disabled{opacity:.55}
.kb-ai-prompt{display:block;margin:0}
.kb-ai-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.kb-ai-textarea{display:block;width:100%;min-height:190px;max-height:36vh;box-sizing:border-box;resize:vertical;padding:13px 15px;border:1px solid #E0D8CB;border-radius:16px;background:#FBFAF7;color:#2C2A25;font-family:var(--kb-mono);font-size:12px;line-height:1.7;outline:none;transition:border-color .14s,background-color .14s,box-shadow .14s;tab-size:2}
.kb-ai-textarea:hover:not(:disabled){border-color:#CEC3B2;background:#FFFFFF}
.kb-ai-textarea:focus{border-color:#A98555;background:#FFFFFF;box-shadow:0 0 0 3px rgba(154,114,57,.12)}
.kb-ai-textarea:disabled{opacity:.65}
.kb-ai-promptfoot{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:6px;font-size:10.5px;color:#99918A;line-height:1.5}
.kb-ai-targets{display:grid;grid-template-columns:1fr 1fr;gap:9px}
.kb-ai-target{display:flex;align-items:flex-start;gap:10px;min-height:58px;padding:11px 13px;border-radius:15px;border:1px solid #E3DCD1;background:#FFFFFF;color:#37342E;text-align:left;transition:background-color .14s,border-color .14s,box-shadow .14s}
.kb-ai-target:hover:not(:disabled){background:#FAF7F1;border-color:#D2C6B4}
.kb-ai-target.is-on{border-color:#B38F5D;background:#FBF6EE;box-shadow:0 0 0 1px rgba(179,143,93,.35),0 4px 12px rgba(89,65,30,.06)}
.kb-ai-target:disabled{opacity:.55;background:#FAF8F4}
.kb-ai-radio{width:15px;height:15px;flex:0 0 15px;margin-top:2px;border-radius:50%;border:1.5px solid #C8BEB0;background:#FFFFFF;box-shadow:inset 0 0 0 3px #FFFFFF;transition:background-color .14s,border-color .14s}
.kb-ai-target.is-on .kb-ai-radio{border-color:#9A7239;background:#9A7239}
.kb-ai-targettext{display:flex;flex-direction:column;gap:3px;min-width:0}
.kb-ai-targettext b{font-size:12.5px;font-weight:700;color:#282520}
.kb-ai-targettext small{font-size:11px;line-height:1.55;color:#7A7267;font-weight:400;overflow-wrap:anywhere}
.kb-ai-bridge-note{display:flex;align-items:flex-start;gap:7px;padding:9px 11px;border-radius:12px;background:#F8F5EF;border:1px solid #ECE5DA;color:#6B6459;font-size:11.5px;line-height:1.6}
.kb-ai-bridge-note svg{flex:0 0 auto;margin-top:2px;color:#8F7B5D}
.kb-ai-bridge-note.is-error{background:#FDF2EE;border-color:#F1D2C7;color:#8A3F2C}
.kb-ai-bridge-note.is-error svg{color:#A14E38}
.kb-ai-draft-choice{display:flex;flex-direction:column;gap:8px;padding:11px 12px;border-radius:14px;background:#FBF8F2;border:1px solid #E9E0D3}
.kb-ai-draft-title{display:flex;align-items:center;gap:6px;font-size:11.5px;font-weight:600;color:#4F4639}
.kb-ai-draft-title svg{color:#9A7239}
.kb-ai-draft-opts{display:flex;flex-wrap:wrap;gap:7px}
.kb-ai-draft-opts button{height:29px;display:inline-flex;align-items:center;gap:5px;padding:0 11px;border-radius:999px;border:1px solid #E0D7C9;background:#FFFFFF;color:#5B554B;font-size:11.5px;transition:background-color .14s,border-color .14s,color .14s}
.kb-ai-draft-opts button:hover:not(:disabled){border-color:#CCBDA7;background:#FFFDF9}
.kb-ai-draft-opts button.is-on{border-color:#A98555;background:#F4EBDD;color:#4A3720;font-weight:600}
.kb-ai-draft-opts button:disabled{opacity:.55}
.kb-ai-replace-note{display:flex;align-items:flex-start;gap:6px;font-size:11px;line-height:1.6;color:#974B35}
.kb-ai-replace-note svg{flex:0 0 auto;margin-top:2px}
.kb-ai-assurance{display:flex;align-items:flex-start;gap:7px;padding:11px 13px;border-radius:13px;background:#F5F3EE;color:#5D584F;font-size:11.5px;line-height:1.65}
.kb-ai-assurance svg{flex:0 0 auto;margin-top:2px;color:#7B633F}
.kb-root .kb-ai-foot{align-items:center;gap:9px;padding:13px 26px;background:#FBFAF7}
.kb-ai-foot-note{margin-right:auto;font-size:11px;color:#938B7E;white-space:nowrap}
.kb-ai-submit{min-width:0}
.kb-ai-submit svg{color:#F5E4C5}
@media (max-width:760px){
  .kb-ai-targets{grid-template-columns:1fr}
  .kb-ai-step em{display:none}
  .kb-ai-foot-note{flex-basis:100%;margin-right:0;text-align:center}
}
@media (max-width:640px){
  .kb-root .kb-modal.kb-ai-modal{max-height:94vh}
  .kb-ai-head{padding:18px 18px 10px}
  .kb-ai-body{padding:4px 18px 16px;gap:14px}
  .kb-root .kb-ai-foot{padding:12px 18px}
  .kb-ai-textarea{min-height:150px}
  .kb-ai-source{padding:12px}
  .kb-ai-sourceicon{width:34px;height:34px;flex-basis:34px}
}
@media (prefers-reduced-motion:reduce){
  .kb-ai-bar,.kb-ai-bar-btn,.kb-ai-preset,.kb-ai-target,.kb-ai-radio,.kb-ai-draft-opts button{animation:none;transition:none}
}

/* ---- AI analysis pro: basket, templates, compare ---- */
.kb-root .kb-headbtn-basket,.kb-root .kb-headbtn-compare{border:1px solid #E4DED5;color:#37342E;background:#FFFFFF;box-shadow:none;font-weight:500;padding:0 14px 0 11px;gap:6px}
.kb-root .kb-headbtn-basket svg,.kb-root .kb-headbtn-compare svg{color:#7C7365}
.kb-root .kb-headbtn-basket:hover,.kb-root .kb-headbtn-compare:hover{color:#1F1E1B;border-color:#CFC8BB;background:#F7F4EF}
.kb-root .kb-headbtn-basket.has-items{border-color:#D8C39F;color:#6B4D21;background:#FCF8F0}
.kb-root .kb-headbtn-basket.has-items svg{color:#9A7239}
.kb-root .kb-headbtn-basket.is-active,.kb-root .kb-headbtn-basket.is-active:hover,.kb-root .kb-headbtn-compare.is-active,.kb-root .kb-headbtn-compare.is-active:hover{background:#1F1E1B;border-color:#1F1E1B;color:#FFFFFF}
.kb-root .kb-headbtn-basket.is-active svg,.kb-root .kb-headbtn-compare.is-active svg{color:#F0D3A2}
.kb-docbtn.kb-doc-ai-add{border-color:#E2DFD8;background:#FFFFFF;color:#4B4740}
.kb-docbtn.kb-doc-ai-add:hover:not(:disabled){background:#F7F5F0;border-color:#CFC9BE;color:#1F1E1B}
.kb-ai-bar-add{border:1px solid #E2DBD0;background:#FFFFFF;color:#4B4740}
.kb-ai-bar-add:hover{background:#F7F4EF;border-color:#D0C5B3;color:#1F1E1B}
.kb-ai-bar-add svg{color:#9A7239}
.kb-ai-srclist{display:flex;flex-direction:column;gap:7px;margin:6px 0 0;padding:0;list-style:none;max-height:176px;overflow-y:auto}
.kb-ai-srcitem{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 8px;padding:7px 9px;border:1px solid #E8E0D4;border-radius:11px;background:rgba(255,255,255,.72)}
.kb-ai-srcitem .kb-ai-sourcetitle{grid-column:1;font-size:12.5px;line-height:1.45}
.kb-ai-srcitem .kb-ai-sourcepath{grid-column:1 / -1;font-size:10.5px}
.kb-ai-srcitem .kb-ai-sourcemeta{grid-column:1 / -1;margin-top:3px;gap:5px 8px;font-size:11px}
.kb-ai-totalmeta{margin-top:10px;padding-top:8px;border-top:1px dashed #E3DACB;justify-content:space-between}
.kb-ai-tpl-desc{display:flex;align-items:flex-start;gap:8px;margin-top:2px;font-size:11.5px;line-height:1.6;color:#756D62}
.kb-ai-tpl-desc span{flex:0 0 auto;padding:1px 8px;border-radius:999px;background:#F3EDE2;color:#71552F;font-size:10.5px;font-weight:600}
.kb-tpl-open{border-style:dashed;color:#6E5B3B}
.kb-ai-preset.is-custom{border-color:#D8C39F;background:#FCF8F0}
.kb-ai-preset.is-custom.is-on{background:#1F1E1B;border-color:#1F1E1B;color:#FFFFFF}

/* basket */
.kb-root .kb-modal.kb-basket-modal{width:min(720px,100%);max-height:90vh}
.kb-basket-count{font-style:normal;font-weight:500;font-size:14px;color:#8B7A60;margin-left:5px;font-family:var(--kb-mono)}
.kb-basket-body{display:flex;flex-direction:column;gap:12px;padding:4px 24px 20px;background:#FFFFFF}
.kb-basket-empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;padding:36px 24px;border:1px dashed #E2D9CB;border-radius:18px;background:#FCFAF6;color:#7A7164;font-size:12.5px;line-height:1.7}
.kb-basket-empty b{font-size:15px;color:#322E27}
.kb-basket-empty p{margin:0;max-width:440px}
.kb-basket-emptyicon{width:54px;height:54px;display:inline-flex;align-items:center;justify-content:center;border-radius:18px;background:#1F1E1B;color:#EACB9B;margin-bottom:4px}
.kb-basket-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:2px 2px 0}
.kb-basket-toolbar > div{display:flex;flex-direction:column;gap:3px;min-width:0}
.kb-basket-toolbar b{font-size:12.5px;color:#302C25}
.kb-basket-toolbar span{font-size:11.5px;color:#8B8275;line-height:1.55}
.kb-basket-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.kb-basket-item{display:flex;align-items:flex-start;gap:8px;padding:12px 12px 12px 14px;border:1px solid #E9E2D7;border-radius:15px;background:#FCFAF7;transition:border-color .14s,background-color .14s}
.kb-basket-item:hover{border-color:#D9CEBC;background:#FFFFFF}
.kb-basket-itemmain{flex:1;min-width:0}
.kb-basket-itemhead{display:flex;align-items:center;gap:7px;min-width:0;flex-wrap:wrap}
.kb-basket-no{width:20px;height:20px;flex:0 0 20px;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;background:#1F1E1B;color:#F2DEBC;font-family:var(--kb-mono);font-size:10px;font-weight:700}
.kb-basket-title{font-size:13px;color:#26231E;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:min(330px,60%)}
.kb-basket-chars{margin-left:auto;font-size:11px;color:#847B6F;font-family:var(--kb-mono)}
.kb-basket-path{margin:4px 0 0 27px;font-family:var(--kb-mono);font-size:10.5px;color:#8C8376;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kb-basket-meta{display:flex;align-items:center;flex-wrap:wrap;gap:5px 8px;margin:7px 0 0 27px;font-size:11px;color:#766D60}
.kb-basket-meta .kb-ai-pill{height:21px;font-size:10.5px}
.kb-basket-excerpt{margin:7px 0 0 27px;padding:8px 10px;border-radius:10px;background:#F5F1EA;color:#5D564C;font-size:11.5px;line-height:1.65;overflow-wrap:anywhere}
.kb-basket-remove{flex:0 0 28px;width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;border-radius:999px;color:#8F8577;border:1px solid transparent;transition:background-color .14s,color .14s,border-color .14s}
.kb-basket-remove:hover{background:#FBEDE7;border-color:#F0D6C9;color:#93452F}
.kb-basket-foot{align-items:center;gap:9px;padding:13px 24px;background:#FBFAF7}

/* compare */
.kb-root .kb-modal.kb-compare-modal{width:min(1160px,100%);max-height:92vh;border-radius:24px}
.kb-compare-head{padding:22px 26px 12px;align-items:flex-start}
.kb-compare-head h3{font-size:24px}
.kb-compare-body{display:flex;flex-direction:column;gap:11px;padding:4px 24px 14px;background:#FFFFFF;min-height:0}
.kb-compare-pickers{display:grid;grid-template-columns:minmax(0,1fr) 38px minmax(0,1fr);gap:9px;align-items:end}
.kb-compare-picker{position:relative;min-width:0}
.kb-compare-picklabel{display:block;margin:0 0 5px 4px;font-family:var(--kb-mono);font-size:10px;font-weight:700;letter-spacing:.08em;color:#8F7C5C;text-transform:uppercase}
.kb-compare-trigger{width:100%;min-height:54px;display:flex;align-items:center;gap:8px;padding:8px 12px;border:1px solid #DDD6CA;border-radius:14px;background:#FBFAF7;text-align:left;transition:border-color .14s,background-color .14s,box-shadow .14s}
.kb-compare-trigger:hover:not(:disabled){background:#FFFFFF;border-color:#C8BBA7}
.kb-compare-picker.is-open .kb-compare-trigger{border-color:#B38F5D;background:#FFFFFF;box-shadow:0 0 0 3px rgba(154,114,57,.10)}
.kb-compare-trigger-title{font-size:12.5px;font-weight:600;color:#2E2B25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:42%}
.kb-compare-trigger small{font-family:var(--kb-mono);font-size:10px;color:#8C8376;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0}
.kb-compare-placeholder{font-size:12px;color:#8C8376;flex:1}
.kb-compare-caret{margin-left:auto;flex:0 0 auto;color:#807668;transition:transform .14s}
.kb-compare-picker.is-open .kb-compare-caret{transform:rotate(90deg)}
.kb-compare-menu{position:absolute;z-index:95;left:0;right:0;top:calc(100% + 6px);max-height:270px;overflow-y:auto;padding:6px;border:1px solid #E3DCD1;border-radius:15px;background:#FFFFFF;box-shadow:0 18px 44px rgba(40,32,20,.20),0 2px 6px rgba(40,32,20,.06);animation:kb-combo-in .13s ease}
.kb-compare-option{width:100%;display:flex;align-items:center;gap:8px;padding:8px 9px;border-radius:10px;text-align:left;color:#34302A;transition:background-color .12s}
.kb-compare-option:hover{background:#F7F3EC}
.kb-compare-option.is-on{background:#F4EDE1}
.kb-compare-option-main{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}
.kb-compare-option-main b{font-size:12px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kb-compare-option-main small{font-family:var(--kb-mono);font-size:10px;color:#8B8275;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kb-compare-option > svg{color:#9A7239;flex:0 0 auto}
.kb-compare-empty-option{padding:14px 10px;font-size:12px;color:#8B8275;line-height:1.6}
.kb-compare-swap{width:36px;height:36px;margin-bottom:9px;display:inline-flex;align-items:center;justify-content:center;border:1px solid #E2DACD;border-radius:999px;background:#FFFFFF;color:#655B4D;transition:background-color .14s,border-color .14s}
.kb-compare-swap:hover:not(:disabled){background:#F7F3EC;border-color:#CFC1AC;color:#1F1E1B}
.kb-compare-swap:disabled,.kb-compare-trigger:disabled{opacity:.55;cursor:default}
.kb-compare-loading{display:flex;align-items:center;justify-content:center;gap:10px;padding:46px 20px;border:1px solid #EEE8DF;border-radius:16px;background:#FCFAF6;color:#7B7265;font-size:12.5px}
.kb-compare-stats{display:flex;align-items:center;flex-wrap:wrap;gap:7px 14px;padding:9px 12px;border:1px solid #E8E1D6;border-radius:13px;background:#FBFAF7;font-size:11.5px;color:#665E52}
.kb-compare-stat{display:inline-flex;align-items:center;gap:5px}
.kb-compare-stat i,.kb-compare-legend i{width:9px;height:9px;display:inline-block;border-radius:3px}
.kb-compare-stat i.is-add,.kb-compare-legend i.is-add{background:#7BAE82}
.kb-compare-stat i.is-del,.kb-compare-legend i.is-del{background:#D58E7C}
.kb-compare-stat i.is-same,.kb-compare-legend i.is-same{background:#D8D1C5}
.kb-compare-stat b{font-family:var(--kb-mono);font-size:12px;color:#241F19}
.kb-compare-stat-meta{margin-left:auto;font-family:var(--kb-mono);font-size:10.5px;color:#8C8376}
.kb-compare-fallback{flex-basis:100%;font-size:11px;color:#8B5E2D}
.kb-compare-legend{display:flex;align-items:center;flex-wrap:wrap;gap:6px 14px;padding:0 4px;font-size:11px;color:#7C7365}
.kb-compare-legend > span{display:inline-flex;align-items:center;gap:5px}
.kb-compare-legend-hint{margin-left:auto;color:#A0978A}
.kb-compare-scroll{flex:1;min-height:220px;max-height:54vh;overflow:auto;border:1px solid #E3DCD1;border-radius:14px;background:#FFFFFF;overscroll-behavior:contain}
.kb-compare-diff{min-width:720px}
.kb-compare-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
.kb-compare-rowhead{position:sticky;top:0;z-index:2;background:#F5F1EA;border-bottom:1px solid #DDD5C8;box-shadow:0 2px 5px rgba(40,32,20,.05)}
.kb-compare-rowhead .kb-compare-side{display:flex;align-items:center;gap:7px;padding:9px 12px;min-width:0;background:transparent;border-right:1px solid #E3DCD1}
.kb-compare-rowhead .kb-compare-side b{font-size:12px;color:#302B23;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kb-compare-rowhead .kb-compare-side:last-child{border-right:0}
.kb-compare-row:not(.kb-compare-rowhead) .kb-compare-side{border-right:1px solid #F0EBE3}
.kb-compare-row:not(.kb-compare-rowhead) .kb-compare-side:last-child{border-right:0}
.kb-compare-side{display:grid;grid-template-columns:42px minmax(0,1fr);align-items:stretch;min-width:0}
.kb-compare-side.is-same{background:#FFFFFF}
.kb-compare-side.is-del{background:#FDF1ED}
.kb-compare-side.is-add{background:#EEF7EF}
.kb-compare-side.is-blank{background:#F8F5F0}
.kb-compare-no{user-select:none;padding:3px 8px 3px 4px;text-align:right;font-family:var(--kb-mono);font-size:10px;line-height:1.9;color:#A0978A;border-right:1px solid #F0EAE1;background:rgba(255,255,255,.42);font-variant-numeric:tabular-nums}
.kb-compare-line{display:block;padding:3px 10px 3px 9px;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;font-family:var(--kb-mono);font-size:11.5px;line-height:1.65;color:#34302A;min-height:1.65em}
.kb-compare-side.is-del .kb-compare-line{color:#713E31}
.kb-compare-side.is-add .kb-compare-line{color:#2D5A35}
.kb-compare-side.is-blank .kb-compare-line{background:repeating-linear-gradient(-45deg,#F8F5F0,#F8F5F0 5px,#F2EEE7 5px,#F2EEE7 10px)}
.kb-compare-truncated{display:flex;align-items:flex-start;gap:6px;font-size:11.5px;line-height:1.6;color:#77694F;background:#FCF7EC;border:1px solid #EFE1C8;border-radius:11px;padding:8px 10px}
.kb-compare-truncated svg{flex:0 0 auto;margin-top:2px;color:#9A7A45}
.kb-compare-empty{padding:46px 20px;text-align:center;border:1px dashed #E0D8CB;border-radius:16px;background:#FCFAF6;color:#7D7467;font-size:12.5px;line-height:1.7}
.kb-compare-empty-title{font-size:15px;font-weight:700;color:#332E27;margin-bottom:3px}
.kb-compare-foot{align-items:center;gap:9px;padding:13px 24px;background:#FBFAF7}

/* templates */
.kb-root .kb-modal.kb-tpl-modal{width:min(920px,100%);max-height:92vh;border-radius:24px}
.kb-tpl-head{padding:22px 26px 12px;align-items:flex-start}
.kb-tpl-head h3{font-size:24px}
.kb-tpl-body{display:grid;grid-template-columns:236px minmax(0,1fr);gap:16px;padding:4px 24px 18px;background:#FFFFFF;align-items:start}
.kb-tpl-list{display:flex;flex-direction:column;gap:5px;padding:6px;border:1px solid #E9E2D7;border-radius:16px;background:#FAF8F4}
.kb-tpl-item{display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:36px;padding:7px 10px;border-radius:10px;text-align:left;font-size:12px;color:#544E45;border:1px solid transparent;transition:background-color .13s,border-color .13s,color .13s}
.kb-tpl-item:hover{background:#FFFFFF;border-color:#E5DDD1;color:#211F1B}
.kb-tpl-item.is-on{background:#1F1E1B;border-color:#1F1E1B;color:#FFFFFF}
.kb-tpl-item > span{display:inline-flex;align-items:center;gap:5px;min-width:0}
.kb-tpl-item small{font-size:10px;color:#9B9285;font-family:var(--kb-mono);flex:0 0 auto}
.kb-tpl-item.is-on small{color:#D9C9AC}
.kb-tpl-item.is-on em{color:#F0D3A2}
.kb-tpl-item em{font-style:normal;color:#A07A42;margin-left:3px}
.kb-tpl-new{margin-top:3px;border-style:dashed;border-color:#DDD3C3;color:#6D5A3E;background:#FFFDF9}
.kb-tpl-new.is-on{background:#1F1E1B;color:#FFFFFF;border-style:solid}
.kb-tpl-new small{color:#9A7B4F}
.kb-tpl-editor{display:flex;flex-direction:column;gap:9px;min-width:0}
.kb-tpl-mode{display:flex;align-items:center;gap:6px;font-size:11px;color:#857967;line-height:1.5}
.kb-tpl-mode svg{color:#9A7239;flex:0 0 auto}
.kb-tpl-editor .kb-field{margin-bottom:2px}
.kb-tpl-editor .kb-field > span{font-size:11px!important;font-weight:600;color:#645B4E!important}
.kb-field.kb-tpl-instruction textarea{display:block;width:100%;height:164px;min-height:140px;box-sizing:border-box;resize:vertical;padding:11px 13px;border:1px solid #DDD7CD;border-radius:15px;background:#FBFAF7;color:#2C2A25;font-family:var(--kb-mono);font-size:12px;line-height:1.65;outline:none;transition:border-color .14s,background-color .14s,box-shadow .14s}
.kb-field.kb-tpl-instruction textarea:hover{border-color:#CFC6B8;background:#FFFFFF}
.kb-field.kb-tpl-instruction textarea:focus{border-color:#A98555;background:#FFFFFF;box-shadow:0 0 0 3px rgba(154,114,57,.12)}
.kb-tpl-vars{padding:9px 10px;border:1px solid #EDE6DC;border-radius:13px;background:#FCFAF6}
.kb-tpl-vars-title{font-size:10.5px;font-weight:600;color:#756B5D;margin-bottom:6px}
.kb-tpl-vars-title span{font-weight:400;color:#9A9082;margin-left:5px}
.kb-tpl-vars-list{display:flex;flex-wrap:wrap;gap:5px}
.kb-tpl-var{height:25px;padding:0 8px;border:1px solid #E0D6C6;border-radius:999px;background:#FFFFFF;color:#5D4F3C;font-family:var(--kb-mono);font-size:10px;transition:background-color .13s,border-color .13s}
.kb-tpl-var:hover{background:#F6EFE2;border-color:#C9B492;color:#34291B}
.kb-tpl-error,.kb-tpl-saved{display:flex;align-items:flex-start;gap:6px;padding:8px 10px;border-radius:11px;font-size:11.5px;line-height:1.55}
.kb-tpl-error{background:#FDF2EE;border:1px solid #F1D2C7;color:#8A3F2C}
.kb-tpl-saved{background:#F1F8F2;border:1px solid #CFE4D1;color:#36653E}
.kb-tpl-error svg,.kb-tpl-saved svg{flex:0 0 auto;margin-top:2px}
.kb-tpl-actions{display:flex;align-items:center;flex-wrap:wrap;gap:7px;margin-top:2px}
.kb-tpl-count{margin-left:auto;font-family:var(--kb-mono);font-size:10px;color:#9B9285}

@media (max-width:1180px){
  .kb-headbtn-basket span,.kb-headbtn-compare span{display:none}
  .kb-root .kb-headbtn-basket,.kb-root .kb-headbtn-compare{width:34px;padding:0;justify-content:center}
}
@media (max-width:760px){
  .kb-root .kb-modal.kb-compare-modal,.kb-root .kb-modal.kb-tpl-modal{max-height:94vh}
  .kb-compare-head,.kb-tpl-head{padding:18px 18px 10px}
  .kb-compare-body{padding:4px 14px 12px}
  .kb-compare-foot{padding:12px 16px}
  .kb-compare-pickers{grid-template-columns:1fr;gap:7px}
  .kb-compare-swap{margin:0 auto}
  .kb-compare-stat-meta{margin-left:0;flex-basis:100%}
  .kb-compare-legend-hint{display:none}
  .kb-tpl-body{grid-template-columns:1fr;padding:4px 16px 14px;gap:10px}
  .kb-tpl-list{flex-direction:row;flex-wrap:wrap;gap:5px}
  .kb-tpl-item{width:auto;flex:1 1 auto;justify-content:center}
  .kb-tpl-new{margin-top:0}
  .kb-docbar .kb-doc-ai-add span{display:none}
  .kb-basket-body{padding:4px 16px 16px}
  .kb-basket-foot{padding:12px 16px;flex-wrap:wrap}
  .kb-basket-title{max-width:52%}
}
@media (max-width:640px){
  .kb-root .kb-modal.kb-basket-modal{max-height:94vh}
  .kb-basket-item{padding:10px}
  .kb-basket-excerpt,.kb-basket-meta,.kb-basket-path{margin-left:0}
  .kb-basket-excerpt{margin-top:8px}
}
@media (prefers-reduced-motion:reduce){
  .kb-headbtn-basket,.kb-headbtn-compare,.kb-ai-bar-add,.kb-doc-ai-add,.kb-basket-item,.kb-basket-remove,.kb-compare-trigger,.kb-compare-caret,.kb-compare-menu,.kb-compare-option,.kb-compare-swap,.kb-tpl-item,.kb-tpl-var{transition:none;animation:none}
}

/* ---- settings redesign, navigation menu & feature switches ---- */
.kb-nav-head{position:relative}
.kb-nav-tools{display:flex;align-items:center;gap:4px;flex:0 0 auto}
.kb-nav-tool{flex:0 0 30px;width:30px;height:30px;display:inline-flex;align-items:center;justify-content:center;border:1px solid #E5DED3;border-radius:999px;background:#FFFFFF;color:#7E7568;transition:background-color .13s,border-color .13s,color .13s}
.kb-nav-tool:hover{background:#F7F4EF;border-color:#D3C7B4;color:#1F1E1B}
.kb-nav-tool.is-open{background:#F4EDE1;border-color:#D3C7B4;color:#3D3120}
.kb-nav-tool:focus-visible{outline:2px solid #B38F5D;outline-offset:2px}
.kb-nav-menu{position:absolute;z-index:45;top:calc(100% + 4px);right:8px;width:196px;display:flex;flex-direction:column;gap:2px;padding:6px;border:1px solid #E3DCD1;border-radius:16px;background:#FFFFFF;box-shadow:0 18px 40px rgba(40,32,20,.18),0 2px 6px rgba(40,32,20,.06);animation:kb-combo-in .12s ease}
.kb-nav-menu-item{width:100%;height:36px;display:flex;align-items:center;gap:9px;padding:0 10px;border-radius:10px;color:#37342E;font-size:12.5px;font-weight:500;text-align:left;white-space:nowrap;transition:background-color .12s,color .12s}
.kb-nav-menu-item svg{flex:0 0 auto;color:#927A58}
.kb-nav-menu-item:hover:not(:disabled),.kb-nav-menu-item:focus-visible{background:#F7F4EF;color:#1F1E1B;outline:none}
.kb-nav-menu-item:disabled{opacity:.42;cursor:not-allowed}
.kb-ai-bar{gap:6px}

.kb-root .kb-modal.kb-modal-settings{width:min(640px,100%);max-height:90vh}
.kb-settings-tabs{display:flex;align-items:center;gap:4px;padding:2px 22px 12px;border-bottom:1px solid #EFEAE1;flex-shrink:0}
.kb-settings-tab{flex:1;height:38px;display:inline-flex;align-items:center;justify-content:center;gap:7px;border-radius:999px;color:#6E675D;font-size:12.5px;font-weight:600;transition:background-color .13s,color .13s}
.kb-settings-tab svg{color:#8B8172}
.kb-settings-tab:hover:not(:disabled):not(.is-on){background:#F7F4EF;color:#1F1E1B}
.kb-settings-tab.is-on{background:#1F1E1B;color:#FFFFFF}
.kb-settings-tab.is-on svg{color:#F0D3A2}
.kb-settings-tab:disabled{opacity:.5;cursor:default}
.kb-settings-tab:focus-visible{outline:2px solid #B38F5D;outline-offset:2px}
.kb-modal-body.kb-settings-body{padding:16px 22px 18px;background:#FFFFFF}
.kb-settings-pane{display:flex;flex-direction:column;gap:12px;min-height:0}
.kb-settings-lead{margin:0;color:#7B7367;font-size:12px;line-height:1.7}
.kb-feature-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.kb-feature-item{display:grid;grid-template-columns:36px minmax(0,1fr) auto;align-items:center;gap:11px;padding:10px 12px;border:1px solid #EEE8DF;border-radius:15px;background:#FCFAF7;transition:border-color .13s,background-color .13s}
.kb-feature-item:hover{border-color:#E0D6C6;background:#FFFFFF}
.kb-feature-ico{width:34px;height:34px;display:inline-flex;align-items:center;justify-content:center;border-radius:11px;background:#F4EDE1;color:#8B682F}
.kb-feature-text{display:flex;flex-direction:column;gap:2px;min-width:0}
.kb-feature-text b{color:#2A2823;font-size:13px;font-weight:600;line-height:1.4}
.kb-feature-text span{color:#867D70;font-size:11.5px;line-height:1.5}
.kb-switch{position:relative;flex:0 0 auto;width:44px;height:26px;border:1px solid #D0C9BD;border-radius:999px;background:#DCD6CC;transition:background-color .16s,border-color .16s}
.kb-switch-thumb{position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#FFFFFF;box-shadow:0 1px 3px rgba(30,25,15,.24);transition:transform .16s ease}
.kb-switch.is-on{background:#1F1E1B;border-color:#1F1E1B}
.kb-switch.is-on .kb-switch-thumb{transform:translateX(18px)}
.kb-switch:disabled{opacity:.55;cursor:default}
.kb-switch:focus-visible{outline:2px solid #B38F5D;outline-offset:2px}
.kb-libcards{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px}
.kb-libcard{display:flex;flex-direction:column;gap:9px;min-width:0;padding:14px;border:1.5px solid #E7E0D5;border-radius:18px;background:#FBFAF7;text-align:left;transition:border-color .14s,background-color .14s,box-shadow .14s}
.kb-libcard:hover:not(:disabled){border-color:#D0C2AD;background:#FFFFFF}
.kb-libcard.is-active{border-color:#B38F5D;background:#FCF8F0;box-shadow:0 0 0 2px rgba(154,114,57,.10)}
.kb-libcard:disabled{opacity:.65;cursor:default}
.kb-libcard:focus-visible{outline:2px solid #B38F5D;outline-offset:2px}
.kb-libcard-main{display:flex;flex-direction:column;gap:9px;flex:1;width:100%;min-width:0;padding:0;border:0;border-radius:10px;background:none;text-align:left;color:inherit}
.kb-libcard-main:disabled{cursor:default}
.kb-libcard-main:focus-visible{outline:2px solid #B38F5D;outline-offset:3px}
.kb-libcard-tools{display:flex;align-items:center;justify-content:flex-end;margin-top:2px;padding-top:9px;border-top:1px dashed #E7E0D5}
.kb-libcard-actual.is-active .kb-libcard-tools{border-top-color:#E5D6BD}
.kb-libcard-change{display:inline-flex;align-items:center;gap:5px;padding:5px 11px;border:1px solid #DDD2BF;border-radius:999px;background:#FFFFFF;color:#6D512B;font-size:11.5px;font-weight:600;line-height:1.4;transition:border-color .14s,background-color .14s,color .14s}
.kb-libcard-change:hover:not(:disabled){border-color:#B38F5D;background:#F8F1E4;color:#3B352D}
.kb-libcard-change:focus-visible{outline:2px solid #B38F5D;outline-offset:2px}
.kb-libcard-change:disabled{opacity:.5;cursor:default}
.kb-libcard-top{display:flex;align-items:center;gap:9px;min-width:0}
.kb-libcard-ico{width:38px;height:38px;flex:0 0 38px;display:inline-flex;align-items:center;justify-content:center;border-radius:12px;background:#1F1E1B;color:#EACB9B}
.kb-libcard-title{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}
.kb-libcard-title b{color:#24231F;font-size:13px;font-weight:700;line-height:1.4}
.kb-libcard-title small{color:#8A8174;font-size:10.5px;line-height:1.45}
.kb-libcard-badge{flex:0 0 auto;padding:3px 8px;border-radius:999px;background:#1F1E1B;color:#F2DEBC;font-size:10px;font-weight:600;line-height:1.4}
.kb-libcard-path{display:block;margin:0;padding:6px 8px;border-radius:8px;background:#F4F0E8;color:#81776A;font-family:var(--kb-mono);font-size:10px;line-height:1.5;overflow-wrap:anywhere}
.kb-libcard-actual.is-missing{border-style:dashed;background:#FCFAF6}
.kb-libcard-path.is-placeholder{background:#FBF4E8;color:#8B6A3A;font-family:var(--kb-sans);font-size:11.5px;font-weight:600}
.kb-libcard-desc{color:#766E62;font-size:11.5px;line-height:1.65}
.kb-libcard-action{margin-top:auto;padding-top:2px;color:#7A5A2D;font-size:11.5px;font-weight:600;line-height:1.5}
.kb-libcard.is-active .kb-libcard-action{color:#3B352D}
.kb-settings-other{display:flex;align-items:flex-start;gap:8px;padding:10px 12px;border:1px solid #EADCC4;border-radius:12px;background:#FBF6EC;color:#74562F;font-size:11.5px;line-height:1.65}
.kb-settings-other svg{flex:0 0 auto;margin-top:2px}
.kb-settings-other code{font-family:var(--kb-mono);font-size:10.5px;overflow-wrap:anywhere}
.kb-synonym-msg{display:flex;align-items:center;gap:7px;padding:9px 12px;border:1px solid #D7E3D2;border-radius:11px;background:#F5FAF3;color:#42613A;font-size:11.5px;line-height:1.55}
.kb-synonym-msg svg{flex:0 0 auto;color:#5C8552}
@media (max-width:760px){.kb-library-banner{padding:8px 12px;gap:8px;flex-wrap:wrap}.kb-library-banner-text b{white-space:normal}.kb-library-banner-btn{margin-left:36px}}
.kb-root .kb-modal-foot.kb-settings-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 22px;background:#FBFAF7;border-top:1px solid #EFEAE1;flex-shrink:0}
.kb-settings-footnote{min-width:0;color:#8B8275;font-size:11px;line-height:1.5}
.kb-settings-foot .kb-btn{flex:0 0 auto}
.kb-syn-explain{display:flex;flex-direction:column;gap:4px;padding:11px 13px;border:1px solid #EDE3D3;border-radius:14px;background:#FBF7F0}
.kb-syn-explain b{color:#4F3D24;font-size:12.5px;font-weight:600;line-height:1.5}
.kb-syn-explain span{color:#7B6A52;font-size:11.5px;line-height:1.65}
.kb-syn-loading{display:flex;align-items:center;justify-content:center;gap:8px;padding:22px 12px;color:#8A8174;font-size:12px}
.kb-syn-groups{display:flex;flex-direction:column;gap:9px}
.kb-syn-empty{display:flex;align-items:flex-start;gap:10px;padding:18px 16px;border:1px dashed #E2D9CB;border-radius:14px;background:#FCFAF6;color:#8B8275}
.kb-syn-empty svg{flex:0 0 auto;margin-top:1px;color:#9A7239}
.kb-syn-empty b{display:block;margin-bottom:2px;color:#3A352D;font-size:12.5px;font-weight:600}
.kb-syn-empty span{font-size:11.5px;line-height:1.6}
.kb-syn-group{padding:10px 12px 12px;border:1px solid #EAE3D8;border-radius:15px;background:#FCFAF7}
.kb-syn-group-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
.kb-syn-group-index{display:inline-flex;align-items:center;gap:6px;color:#857B6D;font-size:11px;font-weight:600}
.kb-syn-group-index em{width:20px;height:20px;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;background:#EFE7DA;color:#70552F;font-family:var(--kb-mono);font-size:10px;font-style:normal}
.kb-syn-group-remove{height:26px;display:inline-flex;align-items:center;gap:4px;padding:0 8px;border-radius:999px;color:#998F80;font-size:10.5px;transition:background-color .12s,color .12s}
.kb-syn-group-remove:hover:not(:disabled){background:#FBEDE7;color:#93452F}
.kb-syn-group-remove:disabled{opacity:.45;cursor:default}
.kb-syn-tokens{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
.kb-syn-chip{display:inline-flex;align-items:center;gap:3px;height:30px;padding:0 4px 0 11px;border:1px solid #E1D8CA;border-radius:999px;background:#FFFFFF;color:#3F392F;font-size:12px;line-height:1}
.kb-syn-chip-remove{width:20px;height:20px;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;color:#968C7C;transition:background-color .12s,color .12s}
.kb-syn-chip-remove:hover:not(:disabled){background:#F6EDE1;color:#5B4A34}
.kb-syn-input{flex:1 1 150px;min-width:120px;height:30px;padding:0 6px;border:0;background:transparent;color:#24231F;font-size:12px;line-height:30px;outline:none}
.kb-syn-input::placeholder{color:#A39A8C}
.kb-syn-addgroup{width:100%;height:38px;display:flex;align-items:center;justify-content:center;gap:6px;border:1px dashed #D7CCBA;border-radius:12px;background:#FCFAF7;color:#6F5A3C;font-size:12px;font-weight:600;transition:background-color .13s,border-color .13s}
.kb-syn-addgroup small{margin-left:4px;color:#928673;font-family:var(--kb-mono);font-size:10px;font-weight:400}
.kb-syn-addgroup:hover:not(:disabled){background:#F8F3EA;border-color:#C8B89F}
.kb-syn-addgroup:disabled{opacity:.45;cursor:default}
.kb-syn-dirty{padding:8px 11px;border:1px solid #EADBC3;border-radius:10px;background:#FBF5EA;color:#8C6B3E;font-size:11.5px;line-height:1.5}
.kb-syn-foot{display:flex;justify-content:flex-end;gap:8px}
@media (max-width:760px){
  .kb-libcards{grid-template-columns:1fr}
  .kb-root .kb-modal.kb-modal-settings{max-height:94vh}
  .kb-modal-body.kb-settings-body{padding:14px 16px 16px}
  .kb-settings-tabs{padding:2px 16px 10px}
  .kb-settings-tab{font-size:12px;gap:5px}
  .kb-settings-tab svg{display:none}
  .kb-root .kb-modal-foot.kb-settings-foot{padding:11px 16px}
}
@media (prefers-reduced-motion:reduce){
  .kb-nav-tool,.kb-nav-menu,.kb-nav-menu-item,.kb-settings-tab,.kb-feature-item,.kb-switch,.kb-switch-thumb,.kb-libcard,.kb-libcard-change,.kb-syn-group-remove,.kb-syn-chip-remove,.kb-syn-addgroup{transition:none;animation:none}
}

`;
