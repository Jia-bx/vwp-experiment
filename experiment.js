// VWP 线上预实验模板：请先填写 DataPipe Experiment ID。
const DATAPIPE_ID = "VElnf3ROOuPe";
const CONFIG = {fixation:500, preview:1000, audioWindow:4000, iti:500,
  validationRadius:200, validationThreshold:50, maxCalibrationAttempts:2};
const POS = ['tl','tr','bl','br'];
const ROLES = ['target','competitor','distractor1','distractor2'];
const POINTS = [[15,15],[50,15],[85,15],[15,50],[50,50],[85,50],[15,85],[50,85],[85,85]];
const VAL_POINTS = [[25,25],[75,25],[25,75],[75,75],[50,50]];
// 校准与验证阶段使用无边距的全视口坐标系。
function calibrationLayout(active){document.body.classList.toggle('vwp-calibration-layout',active);}
const selectors = POS.map(p=>'#'+p);
const gaze = [{type:jsPsychExtensionWebgazer,params:{targets:selectors}}];
let attempts=0, passed=false, started=false, completed=false, lastValidation=null;
const pid = 'P-'+crypto.randomUUID();
function stopCamera(){ try { window.webgazer.end(); } catch(e){ console.warn(e); } }
function download(name, content, mime){
  const url=URL.createObjectURL(new Blob([content],{type:mime}));
  const a=document.createElement('a'); a.href=url; a.download=name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
}
function csvEscape(v){return '"'+String(v??'').replaceAll('"','""')+'"';}
function rawText(jsPsych){
  const all=jsPsych.data.get().values();
  return JSON.stringify({trials:all,interactions:jsPsych.data.getInteractionData().values()},null,2);
}
function csvText(jsPsych){
  const all=jsPsych.data.get().values();
  const cols=['participant','item_id','phase','condition','segment','t_segment_ms','t_trial_ms','t_audio_approx_ms','t_critical_approx_ms','x','y','aoi','role','calibration_pass','trial_index'];
  const lines=[cols.join(',')];
  for(const d of all){
    if(!['preview','audio'].includes(d.segment))continue;
    for(const g of (d.webgazer_data||[])){
      if(!Number.isFinite(g.x)||!Number.isFinite(g.y)||!Number.isFinite(g.t))continue;
      const p=POS.find(p=>{const r=d.webgazer_targets?.['#'+p];return r&&g.x>=r.left&&g.x<r.right&&g.y>=r.top&&g.y<r.bottom;});
      const tAudio=d.segment==='preview'?g.t-CONFIG.preview:g.t;
      const tCritical=d.critical_onset_ms==null?'':tAudio-d.critical_onset_ms;
      const vals=[pid,d.item_id,d.phase,d.condition,d.segment,g.t,tAudio+CONFIG.preview,tAudio,tCritical,g.x,g.y,p||'outside',p?d.position_roles[p]:'outside',d.calibration_pass,d.trial_index];
      lines.push(vals.map(csvEscape).join(','));
    }
  }
  return lines.join('\n');
}
async function sendToDataPipe(file){
  if(!DATAPIPE_ID.trim() || DATAPIPE_ID==='YOUR_EXPERIMENT_ID')throw Error('尚未配置 Experiment ID');
  const body=JSON.stringify({experimentID:DATAPIPE_ID.trim(),filename:file.name,data:file.content});
  if(new TextEncoder().encode(body).length>32*1024*1024)throw Error('文件超过 DataPipe 请求大小上限');
  const response=await fetch('https://pipe.jspsych.org/api/data/',{
    method:'POST',headers:{'Content-Type':'application/json'},body
  });
  if(response.status===201||response.status===202)return response.status;
  let info={};try{info=await response.json();}catch(e){}
  if(info.error==='FILE_EXISTS'||info.error==='OSF_FILE_EXISTS')throw Error('同名文件已存在，请研究者在存储端核对；不要改名重复提交');
  throw Error(info.error||('HTTP '+response.status));
}
function page(html,choice='继续'){return {type:jsPsychHtmlButtonResponse,stimulus:html,choices:[choice]};}
function timed(stimulus,duration,extra={}){return {type:jsPsychHtmlKeyboardResponse,stimulus,choices:'NO_KEYS',trial_duration:duration,...extra};}
function esc(s){return String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');}
async function main(){
  // 设备限制：在加载材料、初始化 jsPsych 及摄像头之前检查。
  const ua = navigator.userAgent || '';
  const platform = navigator.userAgentData?.platform || navigator.platform || '';
  const touchPoints = navigator.maxTouchPoints || 0;
  const touchOnly = touchPoints > 0 &&
    !window.matchMedia('(any-hover: hover)').matches &&
    !window.matchMedia('(any-pointer: fine)').matches;
  const mobileDevice = navigator.userAgentData?.mobile === true ||
    /Android|iPhone|iPad|iPod|Mobile|Tablet|Windows Phone|IEMobile|BlackBerry|webOS|Opera Mini|Kindle|Silk/i.test(ua) ||
    /Android|iOS|iPadOS/i.test(platform) ||
    (/Mac/i.test(platform + ' ' + ua) && touchPoints > 1) || touchOnly;
  if (mobileDevice) {
    document.body.innerHTML = `
      <main lang="zh-CN" style="position:fixed;inset:0;overflow:auto;box-sizing:border-box;background:white;color:#222;padding:24px;display:flex;align-items:center;justify-content:center;font:16px/1.8 system-ui,sans-serif;text-align:center;">
        <section style="max-width:560px;width:100%;margin:auto;">
          <h2 style="font-size:24px;line-height:1.5;">请使用电脑参与实验</h2>
          <p>为了保证眼动数据的准确性，本实验仅支持使用台式电脑或笔记本电脑参与。</p>
          <p>暂不支持手机及平板设备。请复制当前实验链接，在配有摄像头的电脑上打开。</p>
          <p>推荐使用 Chrome 或 Microsoft Edge 浏览器。</p>
        </section>
      </main>`;
    return;
  }
  if(!window.isSecureContext||!navigator.mediaDevices)throw Error('请通过 localhost 或 HTTPS 打开，并使用有摄像头的电脑。');
  const res=await fetch('materials.csv'); if(!res.ok)throw Error('无法读取 materials.csv');
  const parsed=Papa.parse(await res.text(),{header:true,skipEmptyLines:'greedy',transformHeader:h=>h.replace(/^\uFEFF/,'').trim()});
  if(parsed.errors.length)throw Error('CSV 格式有误：'+parsed.errors[0].message);
  const rows=parsed.data.map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,String(v??'').trim()])));
  if(!rows.length||rows.some(r=>!r.item_id||!['practice','main'].includes(r.phase)||!r.condition||!r.audio||ROLES.some(k=>!r[k])||(r.critical_onset_ms&&(!Number.isFinite(Number(r.critical_onset_ms))||Number(r.critical_onset_ms)<0))))throw Error('CSV 存在缺失字段或无效参数。');
  if(new Set(rows.map(r=>r.item_id)).size!==rows.length)throw Error('item_id 必须唯一。');
  if(!rows.some(r=>r.phase==='main'))throw Error('至少需要一个 main trial。');
  document.querySelector('#loading').remove();
  const jsPsych=initJsPsych({extensions:[{type:jsPsychExtensionWebgazer,params:{sampling_interval:34}}],on_finish:()=>{
    calibrationLayout(false);
    stopCamera();
    const el=jsPsych.getDisplayElement();
    if(!started){el.textContent='您已退出测试，未导出数据。';return;}
    const files=[
      {name:pid+'-raw.json',content:rawText(jsPsych),mime:'application/json'},
      {name:pid+'-gaze.csv',content:csvText(jsPsych),mime:'text/csv;charset=utf-8'}
    ];
    el.innerHTML='<h2>实验结束</h2><p id="upload-status" role="status"></p><p><button class="jspsych-btn" id="retry-upload" hidden>重试未成功的上传</button></p><p><button class="jspsych-btn" id="save-json">备用下载 JSON</button> <button class="jspsych-btn" id="save-csv">备用下载 CSV</button></p><p id="save-status" role="status"></p>';
    const status=el.querySelector('#upload-status');
    const retry=el.querySelector('#retry-upload');
    const saved=new Map();
    let busy=false;
    function localFile(f){
      try {download(f.name,(f.name.endsWith('.csv')?'\ufeff':'')+f.content,f.mime);el.querySelector('#save-status').textContent='已发起备用下载，请检查下载记录。';}
      catch(e){el.querySelector('#save-status').textContent='下载失败：'+e.message;}
    }
    el.querySelector('#save-json').onclick=()=>localFile(files[0]);
    el.querySelector('#save-csv').onclick=()=>localFile(files[1]);
    async function upload(){
      if(busy)return; busy=true;retry.hidden=true;
      const errors=[];
      for(const f of files){
        if(saved.has(f.name))continue;
        status.textContent='正在自动提交 '+f.name.split('-').slice(-1)[0]+'，请勿关闭网页。';
        try {saved.set(f.name,await sendToDataPipe(f));}
        catch(e){errors.push(f.name.split('-').slice(-1)[0]+': '+e.message);}
      }
      busy=false;
      if(saved.size===files.length){
        status.textContent=[...saved.values()].includes(202)?'两份数据均已提交，至少一份等待存储服务同步。感谢参与，可以关闭网页。':'两份数据已保存成功。感谢参与，可以关闭网页。';
      }else{
        status.textContent='未完成全部上传（'+saved.size+'/2）。'+errors.join('；')+'。请不要关闭网页，可重试或下载两份备用文件并联系研究者。';
        retry.hidden=false;
      }
    }
    retry.onclick=upload;
    if(completed)void upload();
    else status.textContent='实验未完整结束，未自动提交。如需保留测试记录，请使用备用下载。';
  }});
  jsPsych.data.addProperties({participant:pid,study_version:'datapipe-calibration-diagnostic-2'});
  const timeline=[];
  timeline.push({type:jsPsychHtmlButtonResponse,stimulus:'<h2>VWP 线上预实验</h2><p>接下来使用电脑摄像头估计注视位置。本实验将注视坐标与实验记录通过 DataPipe 传送至研究者的存储空间，不上传摄像头视频；不采集麦克风声音。</p><p>请在光线均匀的环境使用电脑，不要移动窗口或改变缩放。可随时关闭页面退出。</p>',choices:['同意并继续','退出'],on_finish:d=>{if(d.response===1)jsPsych.abortExperiment('您已退出测试。');else started=true;}});
  timeline.push({type:jsPsychPreload,images:[...new Set(rows.flatMap(r=>ROLES.map(k=>r[k])))],audio:[...new Set(rows.map(r=>r.audio))],show_progress_bar:true,continue_after_error:false});
  timeline.push(page('<h2>摄像头授权</h2><p>请允许摄像头权限，并调整姿势，保持头部稳定。</p>'));
  timeline.push({type:jsPsychWebgazerInitCamera});
  timeline.push({type:jsPsychFullscreen,fullscreen_mode:true,message:'<p>摄像头初始化完成。请点击下方按钮进入全屏，随后进行眼动校准。进入全屏后，请勿调整窗口大小。</p>',button_label:'进入全屏'});
  timeline.push({timeline:[
    page('<h2>九点校准</h2><p>请依次注视每个圆点，再点击它。不要只用鼠标寻找圆点。</p>'),
    {type:jsPsychWebgazerCalibrate,calibration_points:POINTS,calibration_mode:'click',repetitions_per_point:1,randomize_calibration_order:true, on_start:()=>{calibrationLayout(true);jsPsych.extensions.webgazer.resetCalibration();},on_finish:()=>calibrationLayout(false)},
    {...page('<h2>眼动验证</h2><p>请保持头部稳定，注视出现的圆点，不需要点击。</p>'),post_trial_gap:1000},
    {type:jsPsychWebgazerValidate,validation_points:VAL_POINTS,on_start:()=>calibrationLayout(true),roi_radius:CONFIG.validationRadius,time_to_saccade:1000,validation_duration:2000,randomize_validation_order:false,show_validation_data:false,on_finish:d=>{
      calibrationLayout(false);
      attempts++;passed=Array.isArray(d.percent_in_roi)&&d.percent_in_roi.length===VAL_POINTS.length&&d.percent_in_roi.every(v=>Number.isFinite(v)&&v>=CONFIG.validationThreshold);
      d.calibration_pass=passed;d.calibration_attempt=attempts;
      d.validation_threshold=CONFIG.validationThreshold;d.validation_radius=CONFIG.validationRadius;
      lastValidation=d;
    }},
    {type:jsPsychHtmlButtonResponse,stimulus:()=>{
      const values=lastValidation?.percent_in_roi||[];
      const points=['左上','右上','左下','右下','正中'];
      const report=points.map((label,i)=>`<li>${label}：${Number.isFinite(values[i])?values[i].toFixed(1)+'%':'无有效数据'}（${Number.isFinite(values[i])&&values[i]>=CONFIG.validationThreshold?'达标':'未达标'}）</li>`).join('');
      const rate=lastValidation?.samples_per_sec;
      return `<h2>第 ${attempts} 次验证：${passed?'通过':'未通过'}</h2><p>容许半径 ${CONFIG.validationRadius} px；每点至少 ${CONFIG.validationThreshold}%</p><ul style="list-style:none;padding:0;line-height:1.7">${report}</ul><p>平均采样率：${Number.isFinite(rate)?rate.toFixed(1)+' Hz':'无有效数据'}</p><p>${passed?'可继续。':attempts<CONFIG.maxCalibrationAttempts?'请调整坐姿、光线，然后重新校准。':'验证未通过，后续只能用于流程测试。'}</p>`;
    },choices:['继续']}
  ],loop_function:()=>!passed&&attempts<CONFIG.maxCalibrationAttempts});
  timeline.push({type:jsPsychHtmlButtonResponse,stimulus:()=>passed?'<h2>验证通过</h2><p>准备进行练习。</p>':'<h2>验证未通过</h2><p>本次只允许继续测试流程，不能视为有效正式实验数据。</p>',choices:['继续']});
  function buildTrial(r,shift){
    const others=jsPsych.randomization.shuffle(ROLES.filter(k=>k!=='target'));
    const roles=others.slice(); roles.splice(shift,0,'target');
    const mapping=Object.fromEntries(POS.map((p,i)=>[p,roles[i]]));
    const html=POS.map(p=>`<div class="aoi" id="${p}"><img src="${esc(r[mapping[p]])}" alt=""></div>`).join('');
    const meta={item_id:r.item_id,phase:r.phase,condition:r.condition,position_roles:mapping,critical_onset_ms:r.critical_onset_ms===''?null:Number(r.critical_onset_ms),audio_file:r.audio};
    const tag=(segment)=>({...meta,segment});
    const note=d=>{d.calibration_pass=passed;d.viewport_width=innerWidth;d.viewport_height=innerHeight;d.fullscreen=!!document.fullscreenElement;};
    return [timed('<span style="font-size:48px">+</span>',CONFIG.fixation,{data:tag('fixation')}),
      timed(html,CONFIG.preview,{extensions:gaze,data:tag('preview'),on_finish:note}),
      {type:jsPsychAudioKeyboardResponse,stimulus:r.audio,prompt:html,choices:'NO_KEYS',response_ends_trial:false,trial_ends_after_audio:false,trial_duration:CONFIG.audioWindow,extensions:gaze,data:tag('audio'),on_finish:note},
      timed('',CONFIG.iti,{data:tag('iti')})];
  }
  const practice=jsPsych.randomization.shuffle(rows.filter(r=>r.phase==='practice'));
  const mainRows=jsPsych.randomization.shuffle(rows.filter(r=>r.phase==='main'));
  const offset=Math.floor(Math.random()*4);
  timeline.push(page('<h2>练习实验</h2><p>先看图片，再听语音。自然注视图片，不需要按键。</p>'));
  practice.forEach((r,i)=>timeline.push(...buildTrial(r,(offset+i)%4)));
  timeline.push(page('<h2>正式流程测试</h2><p>请继续保持头部稳定，听语音并自然观看图片。</p>','开始'));
  mainRows.forEach((r,i)=>timeline.push(...buildTrial(r,(offset+i)%4)));
  timeline.push({type:jsPsychFullscreen,fullscreen_mode:false,on_finish:()=>{completed=true;}});
  await jsPsych.run(timeline);
}
main().catch(e=>{console.error(e);document.body.textContent='启动失败：'+e.message+'。请检查网络、文件路径和浏览器控制台。';});
