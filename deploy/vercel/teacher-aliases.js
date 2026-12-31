'use strict';

// Names stay in this browser profile. Calls to ClassCloud continue to use
// account codes, including grading, exports, reminders and AI requests.
window.TeacherAliases=(()=>{
  const validCode=code=>typeof code==='string'&&/^CS-[A-Z0-9]{8}$/.test(code);
  let owner, names=new Map();
  function parse(value){
    if(!Array.isArray(value)||!value.length||value.length>200)throw Error('Use a valid roster file.');
    const parsed=new Map();
    for(const row of value){
      const name=typeof row?.name==='string'?row.name.trim():'';
      if(!validCode(row?.code)||!name||name.length>100||/[\p{Cc}\p{Cf}]/u.test(name)||parsed.has(row.code))
        throw Error('Check for duplicate codes or invalid names.');
      parsed.set(row.code,name);
    }
    return parsed;
  }
  const key=code=>'cs-teacher-local-names-v1:'+code;
  const paint=(node,code)=>{
    const name=owner===window.ClassCloud?.code?names.get(code)||code:code;
    node.textContent=name+(node.dataset.localStudentSuffix||'');
    node.title=code;
  };
  function mark(node,code,suffix=''){
    if(!validCode(code))return;
    node.dataset.localStudentCode=code;
    node.dataset.localStudentSuffix=suffix;
    paint(node,code);
  }
  function repaint(){
    for(const node of document.querySelectorAll('#dashboard [data-local-student-code]'))
      paint(node,node.dataset.localStudentCode);
  }
  function reset(){
    owner=undefined;
    names=new Map();
    repaint();
  }
  function start(){
    const code=window.ClassCloud?.code;
    if(!validCode(code))return;
    owner=code;
    names=new Map();
    try{
      const stored=localStorage.getItem(key(code));
      if(stored&&stored.length<=32000)names=parse(JSON.parse(stored));
    }catch{}
    const input=document.getElementById('teacher-alias-file');
    const clear=document.getElementById('teacher-alias-clear');
    const status=document.getElementById('teacher-alias-status');
    function refresh(){
      clear.disabled=!names.size;
      status.textContent=names.size?names.size+' names loaded in this browser.':'Showing student codes.';
      repaint();
    }
    input.onchange=async()=>{
      const file=input.files?.[0];
      input.value='';
      if(!file||owner!==code)return;
      try{
        if(file.size>32000)throw Error('Roster file is too large.');
        const parsed=parse(JSON.parse(await file.text()));
        if(owner!==code||window.ClassCloud?.code!==code)return;
        localStorage.setItem(key(code),JSON.stringify([...parsed].map(([code,name])=>({code,name}))));
        names=parsed;
        refresh();
      }catch{
        if(owner===code)status.textContent='Could not import names. Check the roster file and browser storage.';
      }
    };
    clear.onclick=()=>{
      if(owner!==code||window.ClassCloud?.code!==code)return;
      try{localStorage.removeItem(key(code));names=new Map();refresh();}
      catch{status.textContent='Could not clear names from this browser.';}
    };
    refresh();
  }
  return {start,reset,mark};
})();
