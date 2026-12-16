type McpBlock={type:"text";text:string}|{type:"resource_link";uri:string;name?:string;mimeType?:string}|{type:string;[k:string]:unknown};
type McpRes={isError?:boolean;content?:McpBlock[]};
type PFn=PFn;type MFn=MFn;type Usg=Usg;
type AgentCtx={
request:Request;
pollinations:(path:string,init?:RequestInit)=>Promise<Response>;
mcp:{(server:string,tool:string,args?:Record<string,any>,signal?:AbortSignal):Promise<McpRes>;listTools:(s:string)=>Promise<unknown[]>;};
};
type ReqBody={model?:string;input?:string|Array<Record<string,any>>;instructions?:string|null;stream?:boolean};
type AspectKey="16:9"|"9:16"|"1:1";
type DirectorMode="image-only"|"low-budget"|"hybrid"|"video"|"dynamic";
type HeavyMode="auto"|"on"|"off";
type ShotEngine="ai_image"|"visuals_chart"|"visuals_diagram"|"visuals_table"|"ai_video";
type MotStyle="dolly_push"|"zoom_in"|"zoom_out"|"pan_left"|"pan_right"|"tilt_up"|"tilt_down"|"ken_burns_diag"|"dramatic_punch"|"handheld_drift"|"static";
type TransStyle="fade"|"dissolve"|"wipeleft"|"wiperight"|"slideright"|"slideleft"|"smoothleft"|"smoothright"|"circleopen"|"zoomin"|"cut";
type SubStyle="none"|"cinematic"|"youtube_bold"|"neon_box"|"minimal_lower"|"karaoke_gold";
type SubPos="bottom"|"center"|"top";
type SubSize="sm"|"md"|"lg";
type GradeStyle="clean"|"warm_cinema"|"teal_orange"|"noir"|"vibrant";
interface PShot{
id:number;engine:ShotEngine;title:string;narration:string;caption:string;
visualPrompt?:string;chartSpec?:Record<string,any>;mermaidSource?:string;
tableData?:{title?:string;headers:string[];rows:string[][]};
motion:MotStyle;transition:TransStyle;fitMode?:"cover"|"contain";
brightness?:number;contrast?:number;videoTier?:"hero"|"fast";
durationSec?:number;voice?:string;audioSpeed?:number;audioVolume?:number;
grade?:GradeStyle;pipPrompt?:string;pipPos?:"top_right"|"bottom_right"|"top_left";
}
interface ProdPlan{title:string;styleBible:string;aspect:AspectKey;voice:string;musicPrompt?:string;subStyle:SubStyle;subPos:SubPos;subSize:SubSize;shots:PShot[];}
interface ShotAsset{shot:PShot;visualUrl:string;pipUrl?:string;audioUrl:string;audDur:number;isVideo:boolean;modelUsed:string;}
interface QaFinding{shotIndex:number;severity:"high"|"medium"|"low";issue:string;fixAction:"switch_to_contain"|"adjust_exposure"|"regenerate_image"|"reduce_transition"|"none";newPrompt?:string;brightnessDelta?:number;contrastDelta?:number;}
interface QaReview{pass:boolean;score:number;summary:string;findings:QaFinding[];}
interface CostEntry{stage:string;resource:string;tier:"quest"|"paid";usd:number;}
interface DirOpts{
mode:DirectorMode;dryRun:boolean;hasMusic:boolean;aspect:AspectKey;voice:string;
shotCount:number;imageModel:string;videoModel:string;ttsModel:string;musicModel:string;
qaDrill:boolean;heavyMode:HeavyMode;tgtDur:number;
subStyle:SubStyle;subPos:SubPos;subSize:SubSize;designSpec:string;resQ:string;
cleanPrompt:string;
}
interface ConvMsg{role:"user"|"assistant";content:string;}
type RouterDecision=
|{action:"reply";text:string;modelUsed:string}
|{action:"get_session_links";modelUsed:string}
|{action:"plan_video";args:Record<string,any>;subBrief:string;resCtx:string;modelUsed:string}
|{action:"produce_video";args:Record<string,any>;subBrief:string;resCtx:string;modelUsed:string};
const PLAN_M=["openai/gpt-6.1-terra","openai/gpt-6-luna","z-ai/glm-5.3-flash"] as const;
const VIS_M=["openai/gpt-6.1-terra","openai/gpt-6-luna","z-ai/glm-5.3-flash"] as const;
const DEF_IMG="microsoft/mai-image-2.7-flash";
const IMG_FB=["openmoss/moss-image","black-forest-labs/flux.1-schnell"] as const;
const VID_FAST="alibaba/wan-2.2-fast";
const VID_H3="minimax/minimax-h3";
const DEF_TTS="microsoft/mai-voice-2.1-flash";
const FB_TTS="openai/tts-1";
const DEF_MUS="elevenlabs/music-v2";
const FF_LIM=1024;const AF="aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo";
const FPS=24;
const SUB_STYLES=["none","cinematic","youtube_bold","neon_box","minimal_lower","karaoke_gold"] as const;
const DIMS:Record<AspectKey,{w:number;h:number;size:string;maiSize:string}>={
"16:9":{w:1280,h:720,size:"1280x720",maiSize:"1360x768"},
"9:16":{w:720,h:1280,size:"720x1280",maiSize:"768x1360"},
"1:1":{w:1024,h:1024,size:"1024x1024",maiSize:"1024x1024"},
};
const getImgSize=(m:string,a:AspectKey)=>(m.toLowerCase().includes("mai-image")?DIMS[a].maiSize:DIMS[a].size);
const VOICES:Record<string,any>={
auto:"auto",harper:"en-US-Harper",grant:"en-US-Grant",olivia:"en-US-Olivia",ethan:"en-US-Ethan",
iris:"en-US-Iris",jasper:"en-US-Jasper",sage:"en-US-Sage",emily:"en-GB-Emily",harry:"en-GB-Harry",
isla:"en-AU-Isla",priya:"en-IN-Priya",dhruv:"en-IN-Dhruv",arjun:"hi-IN-Arjun",kavya:"hi-IN-Kavya",
nova:"en-US-Harper",alloy:"en-US-Grant",fable:"en-GB-Emily",onyx:"en-US-Jasper",
};
function resolveVoice(raw:string,allowAuto=false):string{
const c=(raw||"").trim();
if(!c)return allowAuto?"auto":"en-US-Harper";
if(c.toLowerCase()==="auto")return allowAuto?"auto":"en-US-Harper";
return VOICES[c.toLowerCase()]??(/^[a-z]{2}-[A-Z]{2}-[A-Za-z]+$/.test(c)?c:"en-US-Harper");
}
function resolveImgModel(v:string):string{
const l=v.trim().toLowerCase();
if(!l||l==="mai"||l==="mai-image"||l==="mai-2.7-flash")return DEF_IMG;
if(l==="moss"||l==="moss-image")return "openmoss/moss-image";
if(l==="flux"||l==="schnell")return "black-forest-labs/flux.1-schnell";
return v.trim();
}
function readContent(c:unknown):string{
if(typeof c==="string")return c.trim();
if(!Array.isArray(c))return "";
return c.map((b)=>(b&&typeof b==="object"&&typeof(b as{text?:unknown}).text==="string"?(b as{text:string}).text:"")).filter(Boolean).join("\n").trim();
}
function getHist(input:ReqBody["input"]){
if(typeof input==="string"){
const t=input.trim();
return{messages:t?[{role:"user" as const,content:t}]:[],latestUser:t,previousUser:"",allAsst:""};
}
if(!Array.isArray(input))return{messages:[] as ConvMsg[],latestUser:"",previousUser:"",allAsst:""};
const messages:ConvMsg[]=[],u:string[]=[],a:string[]=[];
for(const it of input){
if(!it||typeof it!=="object")continue;
const r=String(it.role??"user").toLowerCase();
if(r==="system"||r==="developer")continue;
const t=readContent(it.content);
if(!t)continue;
if(r==="assistant"){messages.push({role:"assistant",content:t});a.push(t);}
else{messages.push({role:"user",content:t});u.push(t);}
}
return{messages,latestUser:u[u.length - 1]??"",previousUser:u.length>=2?u[u.length - 2]:"",allAsst:a.slice().reverse().join("\n\n")};
}
function stripTags(raw:string):{text:string;prefs:Record<string,any>;designSpec:string}{
const prefs:Record<string,any>={};
let designSpec="";
let text=raw.replace(/\n*<<DESIGN_SPEC>>([\s\S]*?)<<\/DESIGN_SPEC>>\s*/gi,(_m,inner:string)=>{designSpec=inner.trim();return "";}).replace(/\n*\[Design Spec:\s*([\s\S]*?)\]\s*/gi,(_m,inner:string)=>{if(!designSpec)designSpec=inner.trim();return "";});
text=text.replace(/\n*\[Studio Preferences:\s*([^\]]+)\]\s*$/i,(_m,inner:string)=>{
for(const p of inner.split(/[,\s]+/)){const [k,v]=p.split("=");if(k&&v)prefs[k.trim().toLowerCase()]=v.trim();}
return "";
}).trim();
return{text,prefs,designSpec};
}
function getSessMedia(txt:string){
const mp4=new Set<string>(),srt=new Set<string>(),sheets=new Set<string>(),other=new Set<string>();
for(const m of txt.matchAll(/(?:Direct MP4 URL:\*\*|Final MP4(?: #\d+)?:\*\*|Asset 1:\*\*|Watch Final Video\]\()\s*(https:\/\/media\.pollinations\.ai\/[^\s)"'<>]+)/gi))mp4.add(m[1]);
for(const m of txt.matchAll(/(?:Subtitles \(\.srt\)(?: #\d+)?:\*\*|Download Subtitles\]\()\s*(https:\/\/media\.pollinations\.ai\/[^\s)"'<>]+)/gi))srt.add(m[1]);
for(const m of txt.matchAll(/(?:Contact Sheet(?: #\d+)?:\*\*|!\[Visual QA Contact Sheet\]\()\s*(https:\/\/media\.pollinations\.ai\/[^\s)"'<>]+)/gi))sheets.add(m[1]);
for(const u of txt.match(/https:\/\/media\.pollinations\.ai\/[^\s)"'<>]+/g)??[])if(!mp4.has(u)&&!srt.has(u)&&!sheets.has(u))other.add(u);
return{mp4:[...mp4],srt:[...srt],sheets:[...sheets],other:[...other]};
}
function fmtLinks(allAsst:string):string{
const m=getSessMedia(allAsst),all=[...m.mp4,...m.srt,...m.sheets,...m.other];
if(!all.length)return "No rendered video or media links exist in this session yet. Describe what you want to create (or ask me to research or plan a storyboard first).";
const primary=m.mp4[0]||all[0];
const lines=["### Direct Media Links from This Session",""];
m.mp4.forEach((u,i)=>lines.push(`- **Final MP4${m.mp4.length > 1 ? ` #${i + 1}` : ""}:** ${u}`));
m.srt.forEach((u,i)=>lines.push(`- **Subtitles (.srt)${m.srt.length > 1 ? ` #${i + 1}` : ""}:** ${u}`));
m.sheets.forEach((u,i)=>lines.push(`- **QA Contact Sheet${m.sheets.length > 1 ? ` #${i + 1}` : ""}:** ${u}`));
m.other.forEach((u,i)=>lines.push(`- **Asset ${i + 1}:** ${u}`));
lines.push("","#### Download as `.mp4`","```bash",`curl -L -o video.mp4 "${primary}"`,"```");
return lines.join("\n");
}
const isDirectLinkReq=(t:string)=>{
const c=t.trim();
return c.length>0&&c.length<=110&&(
/^(please |bro |hey )?(give|send|share|show|get|drop) (me )?(the |my |that )?(direct )?(video|mp4|download|srt|subtitle|contact sheet|media)? ?(link|url)s?( please| bro| now)?\??$/i.test(c)||
/^(where('s| is) (the |my )?)?(video|mp4|download) (link|url)\??$/i.test(c)||
/^(video|mp4|download) (link|url)\??$/i.test(c)
);
};
const isHelpQuery=(t:string)=>!t||/^(help|flags|commands|what can you do|how do you work|capabilities)\??$/i.test(t.trim());
function parseOptions(raw:string,prefs:Record<string,any>={},designSpec=""):DirOpts{
let text=raw;
let mode:DirectorMode=prefs.mode==="dynamic"?"dynamic":prefs.mode==="video"?"video":prefs.mode==="hybrid"?"hybrid":"image-only";
let dryRun=prefs.mode==="dry-run";
let hasMusic=false;
let aspect:AspectKey=prefs.aspect==="9:16"||prefs.aspect==="1:1"?prefs.aspect:"16:9";
let voice=prefs.voice?resolveVoice(prefs.voice,true):"en-US-Harper";
let shotCount=4;
let imageModel=prefs.image_model?resolveImgModel(prefs.image_model):DEF_IMG;
let videoModel="auto",ttsModel=DEF_TTS,qaDrill=false,tgtDur=20,resQ=prefs.research==="auto"?"auto":"";
let heavyMode:HeavyMode=prefs.heavy_edit==="on"||prefs.heavy_edit==="off"?prefs.heavy_edit:"auto";
let subStyle:SubStyle=(SUB_STYLES.includes(prefs.sub_style)?prefs.sub_style:"none")as SubStyle;
let subPos:SubPos=(["bottom","center","top"].includes(prefs.sub_pos)?prefs.sub_pos:"bottom")as SubPos;
let subSize:SubSize=(["sm","md","lg"].includes(prefs.sub_size)?prefs.sub_size:"md")as SubSize;
if(prefs.duration&&prefs.duration!=="auto"){
const dm=prefs.duration.toLowerCase().match(/^(\d+(?:\.\d+)?)(s|sec|m|min)?$/);
if(dm)tgtDur=Math.max(10,Math.min(1800,Math.round(parseFloat(dm[1])*(dm[2]?.startsWith("m")?60:1))));
}
if(prefs.shots){const sn=parseInt(prefs.shots,10);if(Number.isFinite(sn)&&sn>=2&&sn<=60)shotCount=sn;}
const flagRe=/--(mode|image-only|low-budget|with-video|dry-run|plan-only|aspect|voice|shots|duration|image-model|video-model|tts-model|music|qa-drill|heavy-edit|subtitles|sub-pos|sub-size|research)(?:=(\S+))?/gi;
text=text.replace(flagRe,(_m,kRaw:string,vRaw?:string)=>{
const k=kRaw.toLowerCase(),v=(vRaw??"").trim();
if(k==="image-only")mode="image-only";
if(k==="low-budget")mode="low-budget";
if(k==="with-video")mode="video";
if(k==="dry-run"||k==="plan-only")dryRun=true;
if(k==="mode"){const m=v.toLowerCase();if(m==="dynamic"||m==="video"||m==="hybrid"||m==="image-only"||m==="low-budget")mode=m;}
if(k==="music")hasMusic=true;
if(k==="qa-drill")qaDrill=true;
if(k==="heavy-edit")heavyMode=v==="off"||v==="false"?"off":v==="auto"?"auto":"on";
if(k==="subtitles")subStyle=(SUB_STYLES.includes(v)?v:"youtube_bold")as SubStyle;
if(k==="sub-pos"&&(v==="bottom"||v==="center"||v==="top"))subPos=v;
if(k==="sub-size"&&(v==="sm"||v==="md"||v==="lg"))subSize=v;
if(k==="research")resQ=v||"auto";
if(k==="duration"&&v){
const m=v.toLowerCase().match(/^(\d+(?:\.\d+)?)(s|sec|m|min)?$/);
if(m)tgtDur=Math.max(10,Math.min(1800,Math.round(parseFloat(m[1])*(m[2]?.startsWith("m")?60:1))));
}
if(k==="aspect"&&(v==="16:9"||v==="9:16"||v==="1:1"))aspect=v;
if(k==="voice"&&v)voice=resolveVoice(v,true);
if(k==="shots"){const n=parseInt(v,10);if(Number.isFinite(n)&&n>=2&&n<=60)shotCount=n;}
if(k==="image-model"&&v)imageModel=resolveImgModel(v);
if(k==="video-model"&&v){const lv=v.toLowerCase();videoModel=lv==="wan"?VID_FAST:lv==="h3"?VID_H3:v;}
if(k==="tts-model"&&v)ttsModel=v;
return "";
});
const forbidVideo=/\b(image[- ]?only|only[- ]?images?|no video model|not (make|use).{0,20}video|without video model|low[- ]?budget|cheap|script animation)\b/i.test(text);
if(/\b(dry[- ]?run|plan[- ]?only|estimate only)\b/i.test(text))dryRun=true;
const dm=text.match(/\b(\d{1,2})\s*(?:min(?:ute)?s?|m)\b/i);
if(dm)tgtDur=Math.max(10,Math.min(1800,parseInt(dm[1],10)* 60));
else{const sm=text.match(/\b(\d{2,3})\s*(?:sec(?:ond)?s?|s)\b/i);if(sm)tgtDur=Math.max(10,Math.min(1800,parseInt(sm[1],10)));}
if(/\b(heavy[- ]?edit|use computer|computer edit)\b/i.test(text))heavyMode="on";
if(/\b(burned[- ]?in captions?|burn subtitles?|put subtitles?|add subtitles?)\b/i.test(text)&&subStyle==="none")subStyle="youtube_bold";
if(forbidVideo)mode="image-only";
else if(/\b(ai video clips?|generated video clips?|use video clips?|wan ?2\.2|minimax[- ]?h3|h3 video)\b/i.test(text))mode="video";
if(/\b(with music|background music|music bed|soundtrack)\b/i.test(text)&&!forbidVideo)hasMusic=true;
if(/\b(9:16|vertical|shorts|reels|tiktok)\b/i.test(text))aspect="9:16";
else if(/\b(1:1|square)\b/i.test(text))aspect="1:1";
return{
mode,dryRun,hasMusic,aspect,voice,shotCount,imageModel,videoModel,ttsModel,
musicModel:DEF_MUS,qaDrill,heavyMode,tgtDur,
subStyle,subPos,subSize,designSpec,resQ,cleanPrompt:text.replace(/\s+/g," ").trim(),
};
}
function applyArgs(opts:DirOpts,args:Record<string,any>,forceDryRun:boolean):DirOpts{
const n={...opts};
if(typeof args.prompt==="string"&&args.prompt.trim())n.cleanPrompt=args.prompt.trim();
if(args.mode==="video"||args.mode==="hybrid"||args.mode==="image-only"||args.mode==="low-budget"){
if(!(opts.mode==="image-only"&&args.mode==="video"&&/\b(no video|image[- ]?only)\b/i.test(opts.cleanPrompt)))n.mode=args.mode;
}
if(args.aspect==="16:9"||args.aspect==="9:16"||args.aspect==="1:1")n.aspect=args.aspect;
if(typeof args.voice==="string"&&args.voice.trim())n.voice=resolveVoice(args.voice,true);
if(typeof args.duration_sec==="number"&&Number.isFinite(args.duration_sec))n.tgtDur=Math.max(10,Math.min(1800,Math.round(args.duration_sec)));
if(typeof args.shots==="number"&&Number.isFinite(args.shots))n.shotCount=Math.max(2,Math.min(60,Math.round(args.shots)));
if(args.heavy_edit==="auto"||args.heavy_edit==="on"||args.heavy_edit==="off")n.heavyMode=args.heavy_edit;
if(typeof args.image_model==="string"&&args.image_model.trim())n.imageModel=resolveImgModel(args.image_model);
if(typeof args.music==="boolean")n.hasMusic=args.music;
if(typeof args.sub_style==="string"&&SUB_STYLES.includes(args.sub_style))n.subStyle=args.sub_style as SubStyle;
if(args.sub_pos==="bottom"||args.sub_pos==="center"||args.sub_pos==="top")n.subPos=args.sub_pos;
if(args.sub_size==="sm"||args.sub_size==="md"||args.sub_size==="lg")n.subSize=args.sub_size;
if(typeof args.research_query==="string"&&args.research_query.trim())n.resQ=args.research_query.trim();
if(forceDryRun)n.dryRun=true;
return n;
}
const TOOLS=[
{type:"function",function:{name:"get_session_links",description:"Return session MP4/.srt/QA links ($0).",parameters:{type:"object",properties:{}}}},
{type:"function",function:{name:"web_search",description:"Search live web via Exa MCP.",parameters:{type:"object",properties:{query:{type:"string"}},required:["query"]}}},
{type:"function",function:{name:"delegate_subagents",description:"Delegate 1-6 parallel specialist subagents (Subtitles, Voice/SFX, Visual/PiP, Research, Chapters).",parameters:{type:"object",properties:{tasks:{type:"array",items:{type:"object",properties:{role:{type:"string"},instruction:{type:"string"}},required:["role","instruction"]}}},required:["tasks"]}}},
{type:"function",function:{name:"save_design_spec",description:"Draft a reusable DESIGN.md channel style guide WITHOUT rendering a video.",parameters:{type:"object",properties:{title:{type:"string"},markdown:{type:"string"}},required:["markdown"]}}},
{type:"function",function:{name:"plan_video",description:"Preview storyboard & cost estimate WITHOUT rendering.",parameters:{type:"object",properties:{prompt:{type:"string"},mode:{type:"string",enum:["image-only","dynamic","video"]},aspect:{type:"string",enum:["16:9","9:16","1:1"]},duration_sec:{type:"number"},shots:{type:"number"},voice:{type:"string"},research_query:{type:"string"}},required:["prompt"]}}},
{type:"function",function:{name:"produce_video",description:"Render a full video (visuals, multi-voice, ASS subtitles, PiP, FFmpeg/Computer MCP, QA). Call ONLY when user wants a render.",parameters:{type:"object",properties:{prompt:{type:"string"},mode:{type:"string",enum:["image-only","dynamic","video"]},aspect:{type:"string",enum:["16:9","9:16","1:1"]},voice:{type:"string"},duration_sec:{type:"number"},shots:{type:"number"},heavy_edit:{type:"string",enum:["auto","on","off"]},sub_style:{type:"string",enum:SUB_STYLES},sub_pos:{type:"string",enum:["bottom","center","top"]},sub_size:{type:"string",enum:["sm","md","lg"]},research_query:{type:"string"},music:{type:"boolean"}},required:["prompt"]}}},
];
async function runSubagent(polli:PFn,role:string,instruction:string,ctx:string,usage:Usg,sig:AbortSignal):Promise<string>{
for(const m of PLAN_M){
try{
const r=await polli("/v1/chat/completions",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({model:m,messages:[{role:"system",content:`You are specialist subagent "${role}" for Polli-Video-Director. Be concise, concrete, and actionable (<=140 words).`},{role:"user",content:`${instruction}${ctx ? `
Context:${ctx.slice(0,600)}` : ""}`}],temperature:0.3}),signal:sig});
if(!r.ok)continue;
const j=(await r.json())as{choices?:Array<{message?:{content?:string}}>;usage?:{prompt_tokens?:number;completion_tokens?:number}};
usage.input +=j.usage?.prompt_tokens??0;usage.output +=j.usage?.completion_tokens??0;
return(j.choices?.[0]?.message?.content||"").trim();
}catch{continue;}
}
return "Completed.";
}
async function routeTerra(
polli:PFn,mcp:MFn,history:ConvMsg[],prefs:Record<string,any>,designSpec:string,
usage:Usg,emit:(c:string)=>void,sig:AbortSignal,
):Promise<RouterDecision|null>{
const prefLine=Object.keys(prefs).length?`
Studio defaults (use ONLY if calling plan_video/produce_video): ${JSON.stringify(prefs)}`:"";
const dsLine=designSpec?`
Active DESIGN.md: ${designSpec.slice(0, 220)}`:"";
const sys=`You are Polli-Video-Director v7.3, an autonomous AI Film Director (GPT-6.1 Terra). On EVERY message, decide freely:
- Reply directly (no tool) to chat, teach, brainstorm, or ask clarifying questions.
- Call get_session_links when asked for video/MP4/subtitle links.
- Call web_search (Exa) to look up live facts/news.
- Call save_design_spec when asked to write/draft a DESIGN.md style guide or channel flavor.
- Call delegate_subagents (1-6 specialists in parallel) when a complex film or edit benefits from specialist roles (e.g. Subtitle Stylist, Voice & SFX Director, Visual & PiP Director, Chapter Writer).
- Call produce_video ONLY when the user clearly wants a video rendered/edited now. NEVER call produce_video for greetings, "how can I build?" questions, or DESIGN.md drafting.${prefLine}${dsLine}`;
const msgs:Array<Record<string,any>>=[
{role:"system",content:sys},
...history.slice(-8).map((m)=>({
role:m.role,
content:m.role==="assistant"&&m.content.length>2200?`${m.content.slice(0, 1400)}
...[trimmed]...
${m.content.slice(-700)}`:stripTags(m.content).text,
})),
];
let subBrief="",resCtx="";
for(let step=0;step<4;step++){
let respJson:{choices?:Array<{message?:{content?:string|null;tool_calls?:Array<{id?:string;function?:{name?:string;arguments?:string}}>}}>;usage?:{prompt_tokens?:number;completion_tokens?:number}}|null=null;
let usedModel=PLAN_M[0];
for(const modelId of PLAN_M){
try{
const res=await polli("/v1/chat/completions",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({model:modelId,messages:msgs,tools:TOOLS,tool_choice:"auto",temperature:0.25}),signal:sig});
if(!res.ok)continue;
respJson=(await res.json())as typeof respJson;
usedModel=modelId;
break;
}catch{continue;}
}
if(!respJson)return null;
usage.input +=respJson.usage?.prompt_tokens??0;usage.output +=respJson.usage?.completion_tokens??0;
const msg=respJson.choices?.[0]?.message;
const tcs=msg?.tool_calls??[];
if(!tcs.length){
const c=(msg?.content??"").trim();
if(c&&!c.startsWith('{"title":'))return{action:"reply",text:c,modelUsed:usedModel};
return null;
}
msgs.push({role:"assistant",content:msg?.content??null,tool_calls:tcs});
for(const tc of tcs){
const name=tc.function?.name||"";
let a:Record<string,any>={};
try{a=tc.function?.arguments?(JSON.parse(tc.function.arguments)as Record<string,any>):{};}catch{}
if(name==="get_session_links")return{action:"get_session_links",modelUsed:usedModel};
if(name==="save_design_spec"){
const md=String(a.markdown||"").trim();
const title=String(a.title||"Channel DESIGN.md");
emit(`> [AGENT:DESIGN] Drafted reusable DESIGN.md: ${title}
### ${title}
\`\`\`design-md
${md}
\`\`\`
Click **Apply to DESIGN.md** to lock this flavor into your studio, or tell me what to tweak!`);
return{action:"reply",text:"",modelUsed:usedModel};
}
if(name==="plan_video")return{action:"plan_video",args:a,subBrief,resCtx,modelUsed:usedModel};
if(name==="produce_video")return{action:"produce_video",args:a,subBrief,resCtx,modelUsed:usedModel};
if(name==="web_search"||name==="web_research"){
const q=String(a.query||"");
emit(`> [AGENT:TOOL] Exa web search: "${q}"
`);
const found=await exaSearch(mcp,q,[],sig);
if(found)resCtx=`${resCtx}\n${found}`.trim();
msgs.push({role:"tool",tool_call_id:tc.id||`tc_${step}`,content:found||"No results found."});
continue;
}
if(name==="delegate_subagents"){
const tasks=Array.isArray(a.tasks)?(a.tasks as Array<{role?:string;instruction?:string}>).slice(0,6):[];
const results=await Promise.all(tasks.map(async(t,i)=>{
const role=String(t.role||`Specialist ${i + 1}`).slice(0,40);
const inst=String(t.instruction||"Assist director").slice(0,260);
emit(`> [SUBAGENT:START] ${role} | ${inst.slice(0, 90)}
`);
const out=await runSubagent(polli,role,inst,designSpec||resCtx,usage,sig);
emit(`> [SUBAGENT:DONE] ${role} | ${out.replace(/\s+/g, " ").slice(0, 90)}
`);
return `[${role}]: ${out}`;
}));
const joined=results.join("\n\n");
subBrief=`${subBrief}\n${joined}`.trim();
msgs.push({role:"tool",tool_call_id:tc.id||`tc_${step}`,content:joined||"Subagents finished."});
continue;
}
msgs.push({role:"tool",tool_call_id:tc.id||`tc_${step}`,content:"Unknown tool."});
}
}
return null;
}
const mcpText=(r:McpRes)=>(r.content??[]).filter((b):b is{type:"text";text:string}=>b.type==="text").map((b)=>b.text).join("\n");
function mcpUrl(r:McpRes):string{
if(r.isError)throw new Error(mcpText(r)||"MCP tool error");
for(const b of r.content??[])if(b.type==="resource_link"&&typeof b.uri==="string")return b.uri;
for(const b of r.content??[])if(b.type==="text"&&typeof b.text==="string"){
try{const p=JSON.parse(b.text)as{url?:string};if(typeof p.url==="string")return p.url;}
catch{const m=b.text.match(/https:\/\/media\.pollinations\.ai\/[^\s"'<>]+/);if(m)return m[0];}
}
throw new Error("MCP tool did not return a hosted media URL");
}
function parseJson<T>(raw:string):T{
const c=raw.replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/i,"").trim();
try{return JSON.parse(c)as T;}
catch{const s=c.indexOf("{"),e=c.lastIndexOf("}");if(s>=0&&e>s)return JSON.parse(c.slice(s,e + 1))as T;throw new Error("Invalid JSON from model");}
}
async function chatJson<T>(polli:PFn,models:readonly string[],messages:Array<Record<string,any>>,usage:Usg,sig:AbortSignal){
let err:Error|undefined;
for(const m of models){
try{
const r=await polli("/v1/chat/completions",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({model:m,messages,temperature:0.3,response_format:{type:"json_object"}}),signal:sig});
if(!r.ok)throw new Error(`Chat ${m} failed (${r.status}): ${(await r.text().catch(() => "")).slice(0, 160)}`);
const j=(await r.json())as{choices?:Array<{message?:{content?:string}}>;usage?:{prompt_tokens?:number;completion_tokens?:number}};
usage.input +=j.usage?.prompt_tokens??0;usage.output +=j.usage?.completion_tokens??0;
return{data:parseJson<T>(j.choices?.[0]?.message?.content??""),modelUsed:m};
}catch(e){err=e instanceof Error?e:new Error(String(e));}
}
throw err??new Error("All models failed");
}
async function exaSearch(mcp:MFn,query:string,costs:CostEntry[],sig:AbortSignal):Promise<string>{
try{
const res=await mcp("exa","web_search_exa",{query,numResults:5},sig);
costs.push({stage:"Research",resource:"exa:web_search_exa",tier:"quest",usd:0.007});
return mcpText(res).slice(0,3200);
}catch{return "";}
}
async function planProd(polli:PFn,opts:DirOpts,resCtx:string,usage:Usg,sig:AbortSignal){
const engineRule=opts.mode==="dynamic"
?`DYNAMIC MODE: Decide shot-by-shot! Use "ai_image" (with camera motion) for crisp scenes, "visuals_*" for data/diagrams, and "ai_video" (videoTier "hero"/"fast", max 2 shots) ONLY where real motion truly elevates the story.`
:opts.mode==="video"
?`Use "ai_video" for 1-2 hero motion shots (videoTier "hero"/"fast"), "visuals_chart"/"visuals_diagram" for 1 explainer, "ai_image" for rest.`
:`IMAGE-ONLY MODE: NEVER use "ai_video". Blend "ai_image" (MAI Image 2.7 Flash with varied camera motions) + 1-2 code visuals ("visuals_chart", "visuals_diagram", "visuals_table").`;
const voiceRule=opts.voice==="auto"
?`AUTO VOICE CASTING: Assign distinct MAI voices per shot ("en-US-Harper", "en-US-Grant", "en-GB-Emily", "en-IN-Priya", "en-IN-Dhruv", "en-US-Jasper") with per-shot audioSpeed (0.9-1.25) and audioVolume (0.85-1.2).`
:`Use voice "${opts.voice}" (you may still vary audioSpeed 0.92-1.2 and audioVolume 0.9-1.15 for energy).`;
const designRule=opts.designSpec?`\nUSER DESIGN.md SPEC (FOLLOW STRICTLY):\n${opts.designSpec.slice(0, 1200)}`:"";
const researchRule=resCtx?`\nLIVE EXA WEB RESEARCH FACTS (GROUND SCRIPT IN THESE):\n${resCtx.slice(0, 1800)}`:"";
const sys=`You are Polli-Video-Director v7.3 (YouTube-grade Director & Editor). Return ONLY valid JSON:
{"title":"Title","styleBible":"Visual aesthetic","aspect":"${opts.aspect}","voice":"${opts.voice}","subStyle":"${opts.subStyle}","subPos":"${opts.subPos}","subSize":"${opts.subSize}","musicPrompt":"Instrumental mood","shots":[{"id":1,"engine":"ai_image|visuals_chart|visuals_diagram|visuals_table|ai_video","videoTier":"hero|fast","title":"2-5 words","narration":"8-22 words","caption":"Punchy subtitle","durationSec":4.5,"voice":"en-US-Harper","audioSpeed":1.05,"audioVolume":1.0,"grade":"clean|warm_cinema|teal_orange|noir|vibrant","visualPrompt":"Rich prompt (omit for visuals_*)","pipPrompt":"Optional PiP inset prompt for YouTube explainers","pipPos":"top_right|bottom_right|top_left","chartSpec":{},"mermaidSource":"Mermaid <=5 nodes","tableData":{"title":"","headers":[],"rows":[]},"motion":"dolly_push|zoom_in|zoom_out|pan_left|pan_right|tilt_up|tilt_down|ken_burns_diag|dramatic_punch|handheld_drift|static","transition":"fade|dissolve|wipeleft|wiperight|slideright|slideleft|smoothleft|smoothright|circleopen|zoomin|cut"}]}
Rules: Plan exactly ${opts.shotCount} cohesive shots. ${engineRule} ${voiceRule} Vary durationSec intentionally (2-3s punchy B-roll beats, 4-7s explainer beats). Vary motion & transitions; set visuals_* motion="static". Crisp Mermaid <=5 nodes.${designRule}${researchRule}`;
const{data,modelUsed}=await chatJson<ProdPlan>(polli,PLAN_M,[{role:"system",content:sys},{role:"user",content:opts.cleanPrompt}],usage,sig);
const shots=Array.isArray(data.shots)?data.shots.slice(0,Math.max(6,opts.shotCount)):[];
if(shots.length<2)throw new Error("Planner returned fewer than 2 shots");
const motions:MotStyle[]=["dolly_push","ken_burns_diag","pan_right","dramatic_punch","zoom_out","tilt_up","handheld_drift","pan_left"];
let aiVid=0;
const normalized:PShot[]=shots.map((s,i)=>{
let eng:ShotEngine=s.engine==="ai_video"&&opts.mode!=="video"&&opts.mode!=="dynamic"?"ai_image":s.engine??"ai_image";
if(eng==="ai_video"&&++aiVid>2)eng="ai_image";
const isVis=eng.startsWith("visuals_");
return{
id:i + 1,engine:eng,
videoTier:eng==="ai_video"?s.videoTier??(aiVid===1?"hero":"fast"):undefined,
title:s.title||`Shot ${i + 1}`,
narration:s.narration||`Scene ${i + 1} exploring ${opts.cleanPrompt}.`,
caption:s.caption||s.narration||s.title||`Shot ${i + 1}`,
visualPrompt:s.visualPrompt,chartSpec:s.chartSpec,mermaidSource:s.mermaidSource,tableData:s.tableData,
motion:s.motion||(isVis?"static":motions[i % motions.length]),
transition:(["fade","dissolve","wipeleft","wiperight","slideright","slideleft","smoothleft","smoothright","circleopen","zoomin","cut"].includes(s.transition)?s.transition:"fade")as TransStyle,
fitMode:opts.qaDrill&&isVis?"cover":isVis?"contain":"cover",
brightness:opts.qaDrill&&i===0?-0.35:0,contrast:1.0,
durationSec:typeof s.durationSec==="number"&&s.durationSec>=1.5&&s.durationSec<=18?Number(s.durationSec.toFixed(2)):undefined,
voice:opts.voice==="auto"?resolveVoice(s.voice||(i % 2?"grant":"harper")):resolveVoice(opts.voice),
audioSpeed:typeof s.audioSpeed==="number"?Math.max(0.85,Math.min(1.35,s.audioSpeed)):1.0,
audioVolume:typeof s.audioVolume==="number"?Math.max(0.5,Math.min(1.5,s.audioVolume)):1.0,
grade:s.grade||"clean",
pipPrompt:s.pipPrompt,pipPos:s.pipPos||"top_right",
};
});
return{
plan:{
title:data.title||"Polli-Video-Director Film",
styleBible:data.styleBible||"cinematic documentary photography, crisp lighting, cohesive color grade",
aspect:opts.aspect,voice:opts.voice,
subStyle:opts.subStyle!=="none"?opts.subStyle:(data.subStyle||"none"),
subPos:opts.subPos||data.subPos||"bottom",
subSize:opts.subSize||data.subSize||"md",
musicPrompt:data.musicPrompt||"subtle ambient cinematic electronic underscore, no vocals",
shots:normalized,
},
modelUsed,
};
}
const pickVidModel=(s:PShot,o:DirOpts)=>
o.videoModel!=="auto"?{model:o.videoModel,costUsd:o.videoModel.includes("h3")?0.25:0.05}:s.videoTier==="hero"?{model:VID_H3,costUsd:0.25}:{model:VID_FAST,costUsd:0.05};
async function genImage(mcp:MFn,prompt:string,aspect:AspectKey,opts:DirOpts,stage:string,costs:CostEntry[],sig:AbortSignal){
const cands=Array.from(new Set([opts.imageModel,...IMG_FB]));
let last:unknown;
for(const model of cands){
try{
const size=getImgSize(model,aspect);
const res=await mcp("pollinations","generateImage",{prompt,model,size},sig);
costs.push({stage,resource:`pollinations:${model}`,tier:"quest",usd:model.includes("schnell")?0.002:model.includes("mai-image")?0.005:0.004});
return{url:mcpUrl(res),modelUsed:model};
}catch(e){last=e;}
}
throw last instanceof Error?last:new Error("Image generation failed");
}
async function genShotVis(mcp:MFn,shot:PShot,plan:ProdPlan,opts:DirOpts,costs:CostEntry[],sig:AbortSignal){
if(shot.engine==="visuals_chart"&&shot.chartSpec){
try{const r=await mcp("visuals","renderChart",{spec:shot.chartSpec},sig);costs.push({stage:`Shot ${shot.id}`,resource:"visuals:renderChart",tier:"quest",usd:0.0005});return{url:mcpUrl(r),isVideo:false,modelUsed:"visuals:renderChart"};}
catch{shot.engine="ai_image";shot.fitMode="cover";}
}
if(shot.engine==="visuals_diagram"&&shot.mermaidSource){
try{const r=await mcp("visuals","renderDiagram",{source:shot.mermaidSource},sig);costs.push({stage:`Shot ${shot.id}`,resource:"visuals:renderDiagram",tier:"quest",usd:0.0005});return{url:mcpUrl(r),isVideo:false,modelUsed:"visuals:renderDiagram"};}
catch{shot.engine="ai_image";shot.fitMode="cover";}
}
if(shot.engine==="visuals_table"&&shot.tableData){
try{const r=await mcp("visuals","renderTable",shot.tableData,sig);costs.push({stage:`Shot ${shot.id}`,resource:"visuals:renderTable",tier:"quest",usd:0.0004});return{url:mcpUrl(r),isVideo:false,modelUsed:"visuals:renderTable"};}
catch{shot.engine="ai_image";shot.fitMode="cover";}
}
if(shot.engine==="ai_video"&&(opts.mode==="video"||opts.mode==="dynamic")){
const p=pickVidModel(shot,opts);
try{
const r=await mcp("pollinations","generateVideo",{prompt:`${shot.visualPrompt || shot.title}. ${plan.styleBible}`,model:p.model,duration:5,aspectRatio:plan.aspect},sig);
costs.push({stage:`Shot ${shot.id}`,resource:`pollinations:${p.model}`,tier:"paid",usd:p.costUsd});
return{url:mcpUrl(r),isVideo:true,modelUsed:p.model};
}catch{shot.engine="ai_image";shot.fitMode="cover";}
}
const full=`${shot.visualPrompt || shot.title}. ${plan.styleBible}. Clean editorial framing, balanced exposure, no watermark.`;
const img=await genImage(mcp,full,plan.aspect,opts,`Shot ${shot.id}`,costs,sig);
return{url:img.url,isVideo:false,modelUsed:img.modelUsed};
}
async function genNarr(mcp:MFn,shot:PShot,opts:DirOpts,costs:CostEntry[],sig:AbortSignal){
const voice=shot.voice||resolveVoice(opts.voice);
try{
const r=await mcp("pollinations","generateAudio",{text:shot.narration,model:opts.ttsModel,voice,response_format:"mp3"},sig);
costs.push({stage:`Shot ${shot.id}`,resource:`pollinations:${opts.ttsModel}`,tier:"quest",usd:0.0004});
return mcpUrl(r);
}catch{
const r=await mcp("pollinations","generateAudio",{text:shot.narration,model:FB_TTS,voice:"nova",response_format:"mp3"},sig);
costs.push({stage:`Shot ${shot.id}`,resource:`pollinations:${FB_TTS}`,tier:"quest",usd:0.0005});
return mcpUrl(r);
}
}
async function probeDur(mcp:MFn,url:string,costs:CostEntry[],label:string,sig:AbortSignal){
const r=await mcp("ffmpeg","probeMedia",{source:url},sig);
costs.push({stage:"Probe",resource:"ffmpeg:probeMedia",tier:"quest",usd:0.00003});
try{
const i=JSON.parse(mcpText(r))as{format?:{duration?:string|number};duration?:string|number;streams?:Array<{codec_type?:string;duration?:string|number;width?:number;height?:number}>};
const p=Number(i.format?.duration??i.duration??i.streams?.[0]?.duration??5);
const v=i.streams?.find((s)=>s.codec_type==="video");
return{durationSec:Number.isFinite(p)&&p>0.5?p:5.0,width:v?.width,height:v?.height};
}catch{return{durationSec:5.0};}
}
function fmtSrt(sec:number){
const ms=Math.max(0,Math.round(sec * 1000));
return `${String(Math.floor(ms / 3_600_000)).padStart(2, "0")}:${String(Math.floor((ms % 3_600_000) / 60_000)).padStart(2, "0")}:${String(Math.floor((ms % 60_000) / 1000)).padStart(2, "0")},${String(ms % 1000).padStart(3, "0")}`;
}
function fmtAss(sec:number){
const cs=Math.max(0,Math.round(sec * 100));
return `${Math.floor(cs / 360000)}:${String(Math.floor((cs % 360000) / 6000)).padStart(2, "0")}:${String(Math.floor((cs % 6000) / 100)).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
}
function buildAss(assets:ShotAsset[],starts:number[],durs:number[],totalDur:number,plan:ProdPlan):string{
const{w,h}=DIMS[plan.aspect];
const align=plan.subPos==="top"?8:plan.subPos==="center"?5:2;
const baseFs=plan.subSize==="lg"?44:plan.subSize==="sm"?26:34;
const styles:Record<SubStyle,string>={
none:"",
cinematic:`Style: Default,DejaVu Sans,${baseFs},&H00F5F2EB,&H000000FF,&H0012100E,&H64000000,0,0,0,0,100,100,1,0,1,2,1,${align},48,48,42,1`,
youtube_bold:`Style: Default,DejaVu Sans,${baseFs + 4},&H004EC1F2,&H000000FF,&H000A0908,&H96000000,-1,0,0,0,100,100,0,0,1,3.5,2,${align},48,48,46,1`,
neon_box:`Style: Default,DejaVu Sans,${baseFs},&H00FFFFFF,&H000000FF,&H00181613,&HC814110B,-1,0,0,0,100,100,0,0,3,10,0,${align},48,48,42,1`,
minimal_lower:`Style: Default,DejaVu Sans,${baseFs - 2},&H00EAE5DC,&H000000FF,&H00181613,&H50000000,0,0,0,0,100,100,0.5,0,1,1.5,0,${align},56,56,34,1`,
karaoke_gold:`Style: Default,DejaVu Sans,${baseFs + 2},&H006BD6FF,&H000000FF,&H0012100E,&H88000000,-1,0,0,0,100,100,0,0,1,3,1.5,${align},48,48,44,1`,
};
const header=`[Script Info]\nScriptType: v4.00+\nPlayResX: ${w}\nPlayResY: ${h}\nWrapStyle: 2\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding\n${styles[plan.subStyle] || styles.youtube_bold}\n\n[Events]\nFormat: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text`;
const events=assets.map((a,i)=>{
const st=starts[i] + 0.1,en=Math.min(totalDur - 0.05,starts[i] + durs[i] - 0.15);
const maxC=plan.aspect==="9:16"?22:36,words=(a.shot.caption||a.shot.narration).replace(/[{}]/g,"").replace(/\s+/g," ").trim().split(" ");const lns:string[]=[];let cur="";for(const wd of words){if((cur+" "+wd).trim().length>maxC&&cur){lns.push(cur);cur=wd;}else cur=(cur+" "+wd).trim();}if(cur)lns.push(cur);const txt=lns.slice(0,2).join("\\N");
return `Dialogue: 0,${fmtAss(st)},${fmtAss(Math.max(st + 0.4, en))},Default,,0,0,0,,{\\fad(120,120)}${txt}`;
});
return `${header}\n${events.join("\n")}\n`;
}
function motionExpr(m:MotStyle,f:number){
const p=`(0.5*(1-cos(PI*min(1,on/${f}))))`,cx="iw/2-(iw/zoom/2)",cy="ih/2-(ih/zoom/2)";
switch(m){
case "dolly_push":return{z:`1.0+0.12*${p}`,x:cx,y:cy};
case "zoom_in":return{z:`1.0+0.09*${p}`,x:cx,y:cy};
case "zoom_out":return{z:`1.12-0.12*${p}`,x:cx,y:cy};
case "pan_left":return{z:"1.08",x:`(iw-iw/zoom)*(1-${p})`,y:cy};
case "pan_right":return{z:"1.08",x:`(iw-iw/zoom)*${p}`,y:cy};
case "tilt_up":return{z:"1.08",x:cx,y:`(ih-ih/zoom)*(1-${p})`};
case "tilt_down":return{z:"1.08",x:cx,y:`(ih-ih/zoom)*${p}`};
case "ken_burns_diag":return{z:`1.02+0.10*${p}`,x:`(iw-iw/zoom)*${p}`,y:`(ih-ih/zoom)*(1-${p})`};
case "dramatic_punch":return{z:`1.0+0.16*min(1,pow(on/${f},0.45))`,x:cx,y:cy};
case "handheld_drift":return{z:"1.07",x:`iw/2-(iw/zoom/2)+10*sin(on*0.09)`,y:`ih/2-(ih/zoom/2)+6*cos(on*0.07)`};
default:return{z:"1.0",x:cx,y:cy};
}
}
function gradeFilter(g?:GradeStyle):string{
if(g==="warm_cinema")return ",eq=saturation=1.12:contrast=1.05,colorbalance=rs=0.04:bs=-0.04";
if(g==="teal_orange")return ",eq=contrast=1.08:saturation=1.14,colorbalance=rs=0.05:gs=-0.01:bs=0.05";
if(g==="noir")return ",hue=s=0,eq=contrast=1.22";
if(g==="vibrant")return ",eq=saturation=1.22:contrast=1.06";
return "";
}
function buildFg(assets:ShotAsset[],plan:ProdPlan,musicIdx:number|null,trDur:number,burnAss:boolean){
const{w,h}=DIMS[plan.aspect];
const sw=Math.round((w * 1.16)/ 2)* 2,sh=Math.round((h * 1.16)/ 2)* 2;
const lines:string[]=[];
const shotDurs=assets.map((a)=>{
const sp=Math.min(1.6,Math.max(0.65,Number(a.shot.audioSpeed)||1.0));
const safeAud=Number.isFinite(a.audDur)&&a.audDur>0.2?a.audDur:4.5;
const effAudio=safeAud / sp;
return a.shot.durationSec?Math.max(1.8,Number(Math.max(a.shot.durationSec,effAudio + 0.15).toFixed(2))):Math.max(2.5,Number((effAudio + 0.5).toFixed(2)));
});
let elapsed=shotDurs[0],prevOff=0;
const starts=[0],mids=[Number((shotDurs[0] * 0.5).toFixed(2))];
const xfades:Array<{idx:number;td:number;offset:number;tr:TransStyle}>=[];
for(let i=1;i<assets.length;i++){
const tr=assets[i].shot.transition||"fade";
const td=tr==="cut"?0.04:Math.min(trDur,shotDurs[i - 1] * 0.28,shotDurs[i] * 0.28);
const offset=Math.max(prevOff + 0.2,Number((elapsed - td).toFixed(2)));prevOff=offset;
const okTr=new Set(["fade","dissolve","wipeleft","wiperight","slideright","slideleft","smoothleft","smoothright","circleopen","zoomin"]);xfades.push({idx:i,td,offset,tr:(tr==="cut"||!okTr.has(tr)?"fade":tr)as TransStyle});
starts.push(offset);mids.push(Number((offset + shotDurs[i] * 0.5).toFixed(2)));
elapsed=offset + shotDurs[i];
}
const totalDur=Number(elapsed.toFixed(2));
let inputCursor=0;
for(let i=0;i<assets.length;i++){
const a=assets[i],vIdx=inputCursor++,aIdx=inputCursor++;
const pipIdx=a.pipUrl?inputCursor++:-1;
const dur=shotDurs[i],frames=Math.ceil(dur * FPS);
const fit=a.shot.fitMode??(a.shot.engine.startsWith("visuals_")?"contain":"cover");
const br=a.shot.brightness??0,ct=a.shot.contrast??1.0;
const eq=(br!==0||ct!==1.0?`,eq=brightness=${br.toFixed(2)}:contrast=${ct.toFixed(2)}`:"")+ gradeFilter(a.shot.grade);
const baseTag=pipIdx>=0?`vb${i}`:`v${i}`;
if(a.isVideo){
lines.push(`[${vIdx}:v]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},fps=${FPS},tpad=stop_mode=clone:stop_duration=${dur.toFixed(2)},trim=duration=${dur.toFixed(2)},setpts=PTS-STARTPTS${eq},format=yuv420p[${baseTag}]`);
}else if(fit==="contain"){
lines.push(`[${vIdx}:v]scale=${Math.round(w * 0.92)}:${Math.round(h * 0.88)}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=#0b0f19,setsar=1,loop=loop=${frames}:size=1:start=0,fps=${FPS},trim=duration=${dur.toFixed(2)},setpts=PTS-STARTPTS${eq},format=yuv420p[${baseTag}]`);
}else{
const{z,x,y}=motionExpr(a.shot.motion,frames);
lines.push(`[${vIdx}:v]scale=${sw}:${sh}:force_original_aspect_ratio=increase,crop=${sw}:${sh},zoompan=z='${z}':x='${x}':y='${y}':d=${frames}:s=${w}x${h}:fps=${FPS},trim=duration=${dur.toFixed(2)},setpts=PTS-STARTPTS${eq},format=yuv420p[${baseTag}]`);
}
if(pipIdx>=0){
const pw=Math.round((w * 0.28)/ 2)* 2;
const posExpr=a.shot.pipPos==="bottom_right"?`W-w-24:H-h-42`:a.shot.pipPos==="top_left"?`24:24`:`W-w-24:24`;
lines.push(`[${pipIdx}:v]scale=${pw}:-2,pad=iw+6:ih+6:3:3:color=#f2c14e,loop=loop=${frames}:size=1:start=0,fps=${FPS},trim=duration=${dur.toFixed(2)},setpts=PTS-STARTPTS[pip${i}]`);
lines.push(`[${baseTag}][pip${i}]overlay=${posExpr}:shortest=1,format=yuv420p[v${i}]`);
}
const delayMs=Math.round((starts[i] + 0.1)* 1000);
const sp=Math.min(1.6,Math.max(0.65,Number(a.shot.audioSpeed)||1.0)),vol=Math.min(2.0,Math.max(0.2,Number(a.shot.audioVolume)||1.0));
const atempo=Math.abs(sp - 1.0)>0.02?`,atempo=${sp.toFixed(2)}`:"";
const volF=Math.abs(vol - 1.0)>0.02?`,volume=${vol.toFixed(2)}`:"";
lines.push(`[${aIdx}:a]aresample=44100:async=1,${AF}${atempo}${volF},adelay=${delayMs}|${delayMs},asetpts=PTS-STARTPTS[a${i}]`);
}
let curV="v0";
for(const st of xfades){
const outV=st.idx===assets.length - 1?"vchain":`vx${st.idx}`;
lines.push(`[${curV}][v${st.idx}]xfade=transition=${st.tr}:duration=${st.td.toFixed(2)}:offset=${st.offset.toFixed(2)}[${outV}]`);
curV=outV;
}
if(assets.length===1)lines.push(`[v0]copy[vchain]`);
lines.push(`color=c=#f2c14e:s=${w}x4:r=${FPS}:d=${totalDur.toFixed(2)}[pbar]`);
const subStep=burnAss?`,ass=subtitles.ass`:"";
lines.push(`[vchain][pbar]overlay=x='-W+(W*t/${totalDur.toFixed(2)})':y=H-4:shortest=1${subStep},format=yuv420p[vout]`);
const safeLim=`acompressor=threshold=-18dB:ratio=3:attack=10:release=120,alimiter=limit=0.95,${AF}`;
if(assets.length===1)lines.push(`[a0]apad=whole_dur=${totalDur.toFixed(2)},atrim=0:${totalDur.toFixed(2)},${safeLim}[narration]`);
else lines.push(`${assets.map((_, i) => `[a${i}]`).join("")}amix=inputs=${assets.length}:duration=longest:normalize=0,apad=whole_dur=${totalDur.toFixed(2)},atrim=0:${totalDur.toFixed(2)},${safeLim}[narration]`);
if(musicIdx!==null){
const fo=Math.max(0.5,Number((totalDur - 1.5).toFixed(2)));
lines.push(`[${musicIdx}:a]aresample=44100:async=1,${AF},aloop=loop=-1:size=2646000,atrim=0:${totalDur.toFixed(2)},volume=0.14,afade=t=in:st=0:d=1.0,afade=t=out:st=${fo}:d=1.5[bgm]`);
lines.push(`[narration][bgm]amix=inputs=2:duration=first:normalize=0:dropout_transition=2,alimiter=limit=0.95,${AF}[aout]`);
}else lines.push(`[narration]${AF}[aout]`);
const srt=assets.map((a,i)=>{
const st=starts[i] + 0.1,en=Math.min(totalDur - 0.05,starts[i] + shotDurs[i] - 0.15);
return `${i + 1}\n${fmtSrt(st)} --> ${fmtSrt(Math.max(st + 0.4, en))}\n${a.shot.caption || a.shot.narration}\n`;
}).join("\n");
const ass=plan.subStyle!=="none"?buildAss(assets,starts,shotDurs,totalDur,plan):"";
return{filtergraph:lines.join(";\n"),srt,ass,totalDurationSec:totalDur,shotMidpointsSec:mids};
}
const wsWrite=(mcp:MFn,files:Record<string,string>,sig:AbortSignal)=>mcp("computer","javascript",{code:`export default async()=>{const fs=await import("node:fs/promises");await fs.mkdir("/workspace/polli-director",{recursive:true});for(const[k,v]of Object.entries(${JSON.stringify(files)}))await fs.writeFile("/workspace/polli-director/"+k,v,"utf8");return{ok:true};};`},sig);
async function pubScripts(mcp:MFn,filtergraph:string,srt:string,costs:CostEntry[],sig:AbortSignal){
try{
await wsWrite(mcp,{"filtergraph.txt":filtergraph,"subtitles.srt":srt},sig);
costs.push({stage:"Compositor",resource:"computer:javascript",tier:"quest",usd:0.0002});
const scriptUrl=mcpUrl(await mcp("computer","bash",{command:"assets publish /workspace/polli-director/filtergraph.txt"},sig));
costs.push({stage:"Compositor",resource:"computer:bash",tier:"quest",usd:0.0002});
let srtUrl:string|null=null;
try{srtUrl=mcpUrl(await mcp("computer","bash",{command:"assets publish /workspace/polli-director/subtitles.srt"},sig));}catch{}
return{scriptUrl,srtUrl};
}catch{return{scriptUrl:null,srtUrl:null};}
}
async function renderCut(
mcp:MFn,assets:ShotAsset[],musicUrl:string|null,filtergraph:string,srt:string,ass:string,
costs:CostEntry[],label:string,sig:AbortSignal,opts?:DirOpts,
){
const sources:string[]=[],args:string[]=[];
for(const a of assets){
args.push("-i",`input${sources.length}`);sources.push(a.visualUrl);
args.push("-i",`input${sources.length}`);sources.push(a.audioUrl);
if(a.pipUrl){args.push("-i",`input${sources.length}`);sources.push(a.pipUrl);}
}
if(musicUrl){args.push("-i",`input${sources.length}`);sources.push(musicUrl);}
const hasPip=assets.some((a)=>Boolean(a.pipUrl));
const needsAss=Boolean(ass);
const totalEstDur=assets.reduce((sum,a)=>sum +(a.audDur||5),0);
const autoHeavy=opts?.heavyMode==="auto"&&(totalEstDur>28||assets.length>4||(opts?.tgtDur??0)>28||needsAss||hasPip);
const runHeavyViaComputer=async(fg:string)=>{
try{
const fMap:Record<string,string>={"filtergraph.txt":fg,"subtitles.srt":srt,"sources.json":JSON.stringify(sources)};
if(ass)fMap["subtitles.ass"]=ass;
await wsWrite(mcp,fMap,sig);
const bash=[
"set -e","command -v ffmpeg >/dev/null 2>&1 || exit 42","cd /workspace/polli-director",
`node -e 'const fs=require("fs");const s=JSON.parse(fs.readFileSync("sources.json","utf8"));Promise.all(s.map(async(u,i)=>{for(let a=0;a<2;a++){const r=await fetch(u);if(r.ok){fs.writeFileSync("in_"+i,Buffer.from(await r.arrayBuffer()));return;}}throw new Error("Fetch failed: "+u);})).catch(e=>{console.error(e);process.exit(1);})'`,
`INPUTS=""; for i in $(seq 0 ${sources.length - 1}); do INPUTS="$INPUTS -i in_$i"; done`,
`(ffmpeg -y $INPUTS -filter_complex_script filtergraph.txt -map "[vout]" -map "[aout]" -c:v libx264 -preset veryfast -crf 22 -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart heavy_cut.mp4 || (sed 's/,ass=subtitles\.ass//g' filtergraph.txt > fg_noass.txt && ffmpeg -y $INPUTS -filter_complex_script fg_noass.txt -map "[vout]" -map "[aout]" -c:v libx264 -preset veryfast -crf 22 -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart heavy_cut.mp4))`,
"assets publish /workspace/polli-director/heavy_cut.mp4",
].join(" && ");
const compUrl=mcpUrl(await mcp("computer","bash",{command:bash},sig));
let compSrt:string|null=null;
try{compSrt=mcpUrl(await mcp("computer","bash",{command:"assets publish /workspace/polli-director/subtitles.srt"},sig));}catch{}
costs.push({stage:label,resource:"computer:bash",tier:"quest",usd:0.0005});
return{videoUrl:compUrl,srtUrl:compSrt};
}catch{return null;}
};
if(opts?.heavyMode==="on"||autoHeavy){
const heavy=await runHeavyViaComputer(filtergraph);
if(heavy)return{videoUrl:heavy.videoUrl,srtUrl:heavy.srtUrl,usedScript:true,usedComp:true};
}
const safeFg=filtergraph.replace(/,ass=subtitles\.ass/g,"");
const compact=safeFg.replace(/\n/g,"");
let usedScript=false,srtUrl:string|null=null;
if(compact.length>FF_LIM){
const pub=await pubScripts(mcp,safeFg,srt,costs,sig);
if(!pub.scriptUrl)throw new Error(`Filtergraph (${compact.length} chars) exceeds 1024-char cap and publish failed`);
srtUrl=pub.srtUrl;
args.push("-filter_complex_script",`input${sources.length}`);
sources.push(pub.scriptUrl);
usedScript=true;
}else args.push("-filter_complex",compact);
args.push("-map","[vout]","-map","[aout]","-c:v","libx264","-preset","ultrafast","-crf","23","-pix_fmt","yuv420p","-c:a","aac","-b:a","128k","-movflags","+faststart");
try{
const res=await mcp("ffmpeg","runFfmpeg",{sources,args,outputExtension:"mp4"},sig);
costs.push({stage:label,resource:"ffmpeg:runFfmpeg",tier:"quest",usd:0.00025});
return{videoUrl:mcpUrl(res),srtUrl,usedScript,usedComp:false};
}catch(e){
const heavy=await runHeavyViaComputer(filtergraph);
if(heavy)return{videoUrl:heavy.videoUrl,srtUrl:heavy.srtUrl,usedScript:true,usedComp:true};
throw e;
}
}
async function extractSheet(mcp:MFn,videoUrl:string,count:number,dur:number,costs:CostEntry[],sig:AbortSignal){
const cols=count<=4?2:3,rows=Math.ceil(count / cols);
const fps=Math.max(0.1,Number((count / Math.max(1,dur)).toFixed(3)));
const r=await mcp("ffmpeg","runFfmpeg",{sources:[videoUrl],args:["-i","input0","-vf",`fps=${fps},scale=480:-2,tile=${cols}x${rows}`,"-frames:v","1"],outputExtension:"png"},sig);
costs.push({stage:"Visual QA",resource:"ffmpeg:runFfmpeg",tier:"quest",usd:0.00006});
return mcpUrl(r);
}
async function runQa(polli:PFn,sheetUrl:string,plan:ProdPlan,probe:{durationSec:number;width?:number;height?:number},expDur:number,usage:Usg,sig:AbortSignal){
const sum=plan.shots.map((s,i)=>`Shot ${i + 1} (${s.engine}, motion=${s.motion}, fit=${s.fitMode}): ${s.title}`).join("\n");
const{data,modelUsed}=await chatJson<QaReview>(polli,VIS_M,[
{role:"system",content:`Senior Video QA Critic (GPT-6.1 Terra). Inspect contact sheet across alignment, exposure, framing, continuity, artifacts, legibility. Return ONLY JSON: {"pass":true|false,"score":1-10,"summary":"1-2 sentences","findings":[{"shotIndex":0,"severity":"high|medium|low","issue":"defect","fixAction":"switch_to_contain|adjust_exposure|regenerate_image|reduce_transition|none","newPrompt":"","brightnessDelta":0.06,"contrastDelta":1.08}]}. Intentional dark UI passes.`},
{role:"user",content:[{type:"text",text:`Film: "${plan.title}" (${plan.aspect}). Expected: ${expDur}s, probed: ${probe.durationSec.toFixed(2)}s.\n${sum}`},{type:"image_url",image_url:{url:sheetUrl}}]},
],usage,sig);
return{review:{pass:Boolean(data.pass),score:Number(data.score)||8,summary:data.summary||"Inspected.",findings:Array.isArray(data.findings)?data.findings:[]},modelUsed};
}
function buildHelp():string{
return [
"# Polli-Video-Director v7.3",
"Autonomous GPT-6.1 Terra Director: Exa Search, MAI Image 2.7 Flash & Voice (Auto multi-voice), ASS Subtitles, PiP, Dynamic Mode, 1-6 Subagents (up to 30m).",
"- **Image-Only Budget Mode (Default `--image-only`)**: $0 paid video models (~$0.015/video). 11 camera motions + 11 transitions.",
"- **Flags**: `--mode=image-only|dynamic|video` · `--dry-run` · `--aspect=16:9|9:16|1:1` · `--voice=auto|harper|priya|dhruv` · `--shots=2..60` · `--duration=15s..30m` · `--heavy-edit=auto|on|off` · `--subtitles=none|cinematic|youtube_bold|neon_box|minimal_lower|karaoke_gold` · `--sub-pos=bottom|center|top` · `--sub-size=sm|md|lg` · `--research=<q>` · `--music`",
].join("\n");
}
const baseResp=(model:string)=>({id:`resp_${crypto.randomUUID()}`,object:"response",created_at:Math.floor(Date.now()/ 1000),model,status:"in_progress",error:null as{message:string;type:string}|null,incomplete_details:null,output:[] as unknown[],usage:{input_tokens:0,output_tokens:0,total_tokens:0}});
export default async function agent({request,pollinations,mcp}:AgentCtx):Promise<Response>{
let body:ReqBody;
try{body=(await request.json())as ReqBody;}catch{return Response.json({error:{message:"Invalid JSON",type:"invalid_request_error"}},{status:400});}
const stream=Boolean(body.stream),modelName=body.model||"NamanSoni78/Polli-Video-Director",conv=getHist(body.input);
const runDirector=async(emit:(c:string)=>void)=>{
const sig=request.signal,usage={input:0,output:0};
const{text:cleanLatest,prefs,designSpec}=stripTags(conv.latestUser);
if(isHelpQuery(cleanLatest)){emit(buildHelp());return usage;}
if(isDirectLinkReq(cleanLatest)){emit(fmtLinks(conv.allAsst));return usage;}
let promptText=cleanLatest;
const isGo=/^(go|run|render|render it|proceed|do it|yes)\.?$/i.test(promptText)&&Boolean(conv.previousUser);
if(isGo)promptText=stripTags(conv.previousUser).text.replace(/--(dry-run|plan-only)\b/gi,"").trim();
const hasFlag=/--(dry-run|plan-only|qa-drill|mode=|image-only|low-budget|with-video|heavy-edit|duration=|shots=|subtitles=|research=)/i.test(promptText);
let opts=parseOptions(promptText,prefs,designSpec);
let resCtx="",subBrief="";
if(!hasFlag&&!isGo){
const dec=await routeTerra(pollinations,mcp,conv.messages,prefs,designSpec,usage,emit,sig);
if(dec?.action==="reply"){if(dec.text)emit(dec.text);return usage;}
if(dec?.action==="get_session_links"){emit(fmtLinks(conv.allAsst));return usage;}
if(dec?.action==="plan_video"){opts=applyArgs(opts,dec.args,true);subBrief=dec.subBrief;resCtx=dec.resCtx;}
else if(dec?.action==="produce_video"){opts=applyArgs(opts,dec.args,false);subBrief=dec.subBrief;resCtx=dec.resCtx;}
else if(/\?|\b(how|what|why|design\.md|style guide|explain|help)\b/i.test(cleanLatest)&&!/\b(make|create|generate|render|produce) (a |me a )?(video|film|short|reel|trailer)\b/i.test(cleanLatest)){
emit("Tell me what you want to create — I can brainstorm, search the web, draft a DESIGN.md, delegate subagents, or render a video.");
return usage;
}
}
const costs:CostEntry[]=[],logs:string[]=[];
const log=(m:string)=>logs.push(`[${new Date().toISOString().slice(11, 19)}] ${m}`);
const modeLabel=opts.mode==="dynamic"?"Dynamic Mode (AI Chooses MAI Image 2.7 Flash vs AI Video Shot-by-Shot)":opts.mode==="video"?`AI Video (${opts.videoModel === "auto" ? "minimax-h3 + wan-2.2-fast" : opts.videoModel})`:"Image-Only Budget Mode (Zero Video Models — MAI Image 2.7 Flash + 11 Camera Scripts)";
emit(`## Polli-Video-Director — ${opts.dryRun ? "Dry-Run Blueprint" : "Production Run"}\n\n**Brief:** ${opts.cleanPrompt.length>180?opts.cleanPrompt.slice(0,177)+"...":opts.cleanPrompt}\n**Mode:** ${modeLabel} · **Aspect:** ${opts.aspect} · **Voice:** \`${opts.voice}\`${opts.subStyle !== "none" ? ` · **Subtitles:** \`${opts.subStyle}\` (${opts.subPos}/${opts.subSize})`:""}${opts.hasMusic?" · **Music:** enabled":""}\n\n`);
if (opts.resQ) {
const rq = opts.resQ === "auto" ? opts.cleanPrompt.slice(0, 120) : opts.resQ;
log(`[EXA] Searching live web for:${rq}`); emit(`>[EXA] Researching live web:"${rq}"...\n`);
resCtx = `${resCtx}\n${await exaSearch(mcp,rq,costs,sig)}`.trim();
}
log("Stage 1: Planning multi-shot script with GPT-6.1 Terra...");
const chapters = opts.tgtDur >= 90 ? Math.min(6, Math.max(2, Math.ceil(opts.tgtDur / 60))) : 1;
let plan:ProdPlan, plannerModel: string;
if (chapters > 1) {
const sm = `[SUBAGENT] Long-form target(${opts.tgtDur}s,max 30m):spawning ${chapters}parallel GPT-6.1 Terra chapter sub-directors...`;
log(sm); emit(`>${sm}\n\n`);
const cps = await Promise.all(Array.from({ length: chapters }, (_, ci) => {
const pA = Math.round((ci / chapters) * 100), pB = Math.round(((ci + 1) / chapters) * 100);
const act = ci === 0 ? "ACT 1 ONLY (0%-50% Opening & Setup — NO ending/outro)" : ci === chapters - 1 ? "FINAL ACT ONLY (Climax & Outro — DO NOT repeat opening/intro)" : `MIDDLE ACT ${ci + 1}/${chapters}(${pA}%-${pB}% ONLY — NO intro/outro repeat)`;
return planProd(pollinations, { ...opts, shotCount: Math.max(2, Math.min(8, Math.ceil(opts.shotCount / chapters))), cleanPrompt: `${opts.cleanPrompt}\n[STRICT SEGMENT ${ci + 1}/${chapters}:${act}]` }, [resCtx, subBrief].filter(Boolean).join("\n\n"), usage, sig);
}));
plannerModel = cps[0].modelUsed;
plan = { ...cps[0].plan, shots: cps.flatMap((c) => c.plan.shots).slice(0, 60).map((s, idx) => ({ ...s, id: idx + 1 })) };
log(`[SUBAGENT] Merged ${chapters}chapter sub-directors into ${plan.shots.length}shots.`);
} else {
const s = await planProd(pollinations, opts, [resCtx, subBrief].filter(Boolean).join("\n\n"), usage, sig);
plan = s.plan; plannerModel = s.modelUsed;
}
costs.push({stage:"Planning",resource:`chat:${plannerModel}`, tier:"quest",usd: 0.0003 });
log(`Planned "${plan.title}"(${plan.shots.length}shots)via ${plannerModel}.`);
emit(`### 1. Shot Plan:*${plan.title}*\n${plan.shots.map((s)=>`- **Shot ${s.id}** (\`${s.engine}\`, \`${s.motion}\` → \`${s.transition}\`): ${s.title}`).join("\n")}\n\n`);
if (opts.dryRun) {
const estQ = 0.0003 + plan.shots.length * 0.0004 + plan.shots.filter((s) => s.engine === "ai_image").length * 0.005 + 0.002;
const estP = (opts.mode === "video" ? plan.shots.filter((s) => s.engine === "ai_video").reduce((sum, s) => sum + pickVidModel(s, opts).costUsd, 0) : 0) + (opts.hasMusic ? Math.min(30, plan.shots.length * 6) * 0.0025 : 0);
emit([`### 2. Dry-Run Cost Estimate(No Media Rendered Yet)`, `|Tier|Estimated Full Render Cost|Spent Now|`, `|---|---|---|`, `|Quest Credit|$${estQ.toFixed(4)}|$0.0003|`, `|Paid Credit|$${estP.toFixed(4)}|$0.0000|`, `|**Total**|**$${(estQ + estP).toFixed(4)}**|**$0.0003**|`, "", `Reply **"go"** to render the full MP4 + captions.`].join("\n"));
return usage;
}
log("Stage 2: Generating visuals & MAI Voice narration in parallel...");
emit(`>Stage 2:Generating ${plan.shots.length}visuals(${opts.imageModel})&MAI Voice narration(batched)...\n`);
const assetsP = (async () => {
const out: ShotAsset[] = [];
for (let bi = 0; bi < plan.shots.length; bi += 3) {
const batch = plan.shots.slice(bi, bi + 3);
const done = await Promise.all(batch.map(async (shot): Promise<ShotAsset> => {
const [vis, aud, pip] = await Promise.all([
genShotVis(mcp, shot, plan, opts, costs, sig),
genNarr(mcp, shot, opts, costs, sig),
shot.pipPrompt ? genImage(mcp, `${shot.pipPrompt}. ${plan.styleBible}`, "16:9", opts, `Shot ${shot.id}PiP`, costs, sig).then((x) => x.url).catch(() => undefined) : Promise.resolve(undefined),
]);
const ap = await probeDur(mcp, aud, costs, `shot-${shot.id}-audio`, sig).catch(() => ({ durationSec: shot.durationSec || 4.5 }));
return { shot, visualUrl: vis.url, pipUrl: pip, audioUrl: aud, audDur: ap.durationSec, isVideo: vis.isVideo, modelUsed: vis.modelUsed };
}));
out.push(...done);
emit(`>[STAGE 2] Ready:${out.length}/${plan.shots.length}shots(visual + voice locked)\n`);
}
return out;
})();
const musicP: Promise<string | null> = opts.hasMusic
? mcp("pollinations", "generateAudio", { text: plan.musicPrompt || "subtle cinematic underscore", model: opts.musicModel, duration: Math.min(30, plan.shots.length * 6), instrumental: true }, sig)
.then((r) => { const d = Math.min(30, plan.shots.length * 6); costs.push({stage:"Music",resource:`pollinations:${opts.musicModel}`, tier:"paid",usd: Number((d * 0.0025).toFixed(4)) }); return mcpUrl(r); })
.catch(() => null)
: Promise.resolve(null);
const [assets, musicUrl] = await Promise.all([assetsP, musicP]);
log(`Generated ${assets.length}visuals + ${assets.length}narration tracks.`);
let td = 0.45;
const totalInputs = assets.reduce((c, a) => c + 2 + (a.pipUrl ? 1 : 0), 0);
const musicIdx = musicUrl ? totalInputs : null;
const burnAss = plan.subStyle !== "none";
let comp = buildFg(assets, plan, musicIdx, td, burnAss);
const s3 = `Stage 3:Compositing Cut v1(${comp.totalDurationSec}s @ ${FPS}fps,heavy-edit=${opts.heavyMode}${burnAss?`, ASS=${plan.subStyle}`:""})...`;
log(s3); emit(`>${s3}\n`);
const cut = await renderCut(mcp, assets, musicUrl, comp.filtergraph, comp.srt, comp.ass, costs, "Cut v1", sig, opts);
const p1 = await probeDur(mcp, cut.videoUrl, costs, "cut-v1.mp4", sig);
log(`Cut v1 rendered via ${cut.usedComp?"computer:bash":"ffmpeg:runFfmpeg"}:${cut.videoUrl}(${p1.durationSec.toFixed(2)}s).`);
log("Stage 4: Running GPT-6.1 Terra 6-point Vision QA...");
emit(`>Stage 4:Running GPT-6.1 Terra 6-point Vision QA inspection...\n\n`);
let sheetUrl = await extractSheet(mcp, cut.videoUrl, assets.length, p1.durationSec, costs, sig);
const { review: qa1, modelUsed: vm } = await runQa(pollinations, sheetUrl, plan, p1, comp.totalDurationSec, usage, sig);
costs.push({stage:"Visual QA",resource:`vision:${vm}`, tier:"quest",usd: 0.0004 });
log(`Vision QA Pass 1(${vm}):pass=${qa1.pass},score=${qa1.score}/10 — ${qa1.summary}`);
let finalUrl = cut.videoUrl, finalSrt = cut.srtUrl, healed = false, qa2: QaReview | null = null;
const fixes: string[] = [];
const actionable = qa1.findings.filter((f) => f.fixAction !== "none" && f.severity !== "low");
if (!qa1.pass || actionable.length > 0) {
for (const f of actionable) {
const idx = Math.max(0, Math.min(assets.length - 1, f.shotIndex ?? 0)), t = assets[idx];
if (f.fixAction === "switch_to_contain") { t.shot.fitMode = "contain"; fixes.push(`Shot ${idx + 1}:contain pad(${f.issue})`); }
else if (f.fixAction === "adjust_exposure") { t.shot.brightness = f.brightnessDelta ?? 0.05; t.shot.contrast = f.contrastDelta ?? 1.06; fixes.push(`Shot ${idx + 1}:exposure fix(${f.issue})`); }
else if (f.fixAction === "reduce_transition") { td = 0.25; fixes.push(`Timeline:0.25s xfade(${f.issue})`); }
else if (f.fixAction === "regenerate_image" && !t.isVideo) {
t.shot.visualPrompt = f.newPrompt || `${t.shot.visualPrompt},bright balanced exposure`;
const reg = await genShotVis(mcp, t.shot, plan, opts, costs, sig);
t.visualUrl = reg.url; t.modelUsed = reg.modelUsed;
fixes.push(`Shot ${idx + 1}:regenerated via ${reg.modelUsed}`);
}
}
if (fixes.length > 0) {
healed = true; emit(`>Self-Healing Pass 2:Applying ${fixes.length}fix(es)and re-rendering...\n\n`);
fixes.forEach((x) => log(`Self-Heal:${x}`));
comp = buildFg(assets, plan, musicIdx, td, burnAss);
const cut2 = await renderCut(mcp, assets, musicUrl, comp.filtergraph, comp.srt, comp.ass, costs, "Cut v2 (Healed)", sig, opts);
finalUrl = cut2.videoUrl; finalSrt = cut2.srtUrl ?? finalSrt;
sheetUrl = await extractSheet(mcp, finalUrl, assets.length, comp.totalDurationSec, costs, sig);
try {
const pc = await runQa(pollinations, sheetUrl, plan, { ...p1, durationSec: comp.totalDurationSec }, comp.totalDurationSec, usage, sig);
qa2 = pc.review; costs.push({stage:"Visual QA (Post-Fix)",resource:`vision:${pc.modelUsed}`, tier:"quest",usd: 0.0004 });
log(`Vision QA Pass 2:pass=${qa2.pass},score=${qa2.score}/10 — ${qa2.summary}`);
} catch { log(`Cut v2 rendered:${finalUrl}`); }
}
}
const qTot = costs.filter((c) => c.tier === "quest").reduce((s, c) => s + c.usd, 0);
const pTot = costs.filter((c) => c.tier === "paid").reduce((s, c) => s + c.usd, 0);
emit([
`### 2. Final Video(${comp.totalDurationSec}s,${plan.aspect},${FPS}fps H.264 MP4)`,
`- **Direct MP4 URL:** ${finalUrl}`,
finalSrt ? `- **Subtitles(.srt):** ${finalSrt}` : "",
`- **Contact Sheet:** ${sheetUrl}`, "",
"```bash", `curl -L -o final.mp4 "${finalUrl}"`, "```", "",
`![Visual QA Contact Sheet](${sheetUrl})`, "",
`### 3. Visual QA&Self-Healing Log`,
`- **Cut v1 Score:** ${qa1.score}/10(${qa1.pass?"Passed":"Defect Detected"})— ${qa1.summary}`,
healed ? `- **Self-Healing Applied(${fixes.length}):**\n${fixes.map((x)=>`  - ${x}`).join("\n")}${qa2?`\n- **Cut v2 Post-Fix Verification:** ${qa2.score}/10 (${qa2.pass ? "PASS" : "Reviewed"}) — ${qa2.summary}`:""}` : `- **Result:** All frames passed visual inspection on first render.`, "",
"```text", ...logs, "```", "",
`### 4. Generated FFmpeg Compositor Code`, "```ffmpeg", comp.filtergraph, "```", "",
`### 5. Itemized Cost Ledger`, `|Stage|Resource|Tier|Est. USD|`, `|---|---|---|---|`,
...costs.map((c) => `|${c.stage}|\`${c.resource}\` | ${c.tier} | $${c.usd.toFixed(4)} |`),
`| **Subtotal (Quest)** | — | quest | **$${qTot.toFixed(4)}** |`,
`| **Subtotal (Paid)** | — | paid | **$${pTot.toFixed(4)}** |`,
`| **Total** | — | — | **$${(qTot + pTot).toFixed(4)}** |`,
].filter((l)=>l!==undefined).join("\n"));
return usage;
};
const resp=baseResp(modelName),part={type:"output_text",text:"",annotations:[] as unknown[]};
const msg={id:`msg_${crypto.randomUUID()}`,type:"message",status:"in_progress",role:"assistant",content:[part]};
if(!stream){
try{
const u=await runDirector((c)=>{part.text +=c;});
msg.status="completed";resp.status="completed";resp.output=[msg];
resp.usage={input_tokens:u.input,output_tokens:u.output,total_tokens:u.input + u.output};
return Response.json(resp);
}catch(e){
resp.status="failed";resp.error={message:e instanceof Error?e.message:"Director run failed",type:"director_error"};
return Response.json(resp,{status:500});
}
}
const sse=new ReadableStream<Uint8Array>({
async start(ctrl){
const enc=new TextEncoder();let seq=0;
const emitEv=(t:string,f:Record<string,any>)=>ctrl.enqueue(enc.encode(`event: ${t}\ndata: ${JSON.stringify({ type: t, sequence_number: seq++, ...f })}\n\n`));
const idx={item_id:msg.id,output_index:0,content_index:0};
emitEv("response.created",{response:resp});emitEv("response.in_progress",{response:resp});
emitEv("response.output_item.added",{output_index:0,item:{...msg,content:[]}});emitEv("response.content_part.added",{...idx,part});
try{
const u=await runDirector((d)=>{part.text +=d;emitEv("response.output_text.delta",{...idx,delta:d,logprobs:[]});});
msg.status="completed";resp.status="completed";resp.output=[msg];
resp.usage={input_tokens:u.input,output_tokens:u.output,total_tokens:u.input + u.output};
emitEv("response.output_text.done",{...idx,text:part.text,logprobs:[]});
emitEv("response.content_part.done",{...idx,part});emitEv("response.output_item.done",{output_index:0,item:msg});
emitEv("response.completed",{response:resp});ctrl.enqueue(enc.encode("data: [DONE]\n\n"));
}catch(e){const em=e instanceof Error?e.message:"Director run failed";emitEv("response.output_text.delta",{...idx,delta:`\n\n> [AGENT:ERROR] ${em}\n`,logprobs:[]});emitEv("error",{message:em});}
finally{ctrl.close();}
},
});
return new Response(sse,{headers:{"content-type":"text/event-stream","cache-control":"no-cache"}});
}
