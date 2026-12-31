'use strict';
// Localise stable syllabus keys for display only. Keep IDs and submissions intact.
window.CSEnglish=(()=>{
  const labels=new Map([["数制与单位", "Number systems"], ["补码运算", "Signed integers"], ["字符编码", "Character encoding"], ["图像表示", "Images"], ["声音采样", "Sound sampling"], ["数据压缩", "Data compression"], ["局域网与广域网", "LANs and WANs"], ["网络架构与客户端", "Clients and servers"], ["网络拓扑与传输", "Network topologies"], ["网络硬件", "Network hardware"], ["有线与无线传输", "Wired and wireless media"], ["以太网与冲突处理", "Ethernet and collisions"], ["IP 地址与子网", "IP addresses and subnets"], ["云计算", "Cloud computing"], ["互联网与网页访问", "The web and the Internet"], ["嵌入式系统", "Embedded systems"], ["传感器与执行器", "Sensors and actuators"], ["监测、控制与反馈", "Monitoring and control"], ["主存与只读存储器", "RAM and ROM"], ["静态与动态内存", "SRAM and DRAM"], ["辅助存储与介质", "Secondary storage"], ["输入与输出设备", "Input and output devices"], ["设备缓冲区", "Device buffers"], ["逻辑门的功能", "Logic gates"], ["逻辑电路与表达式", "Logic circuits"], ["真值表推演", "Completing truth tables"], ["真值表反推与纠错", "Checking truth tables"], ["处理器结构与总线", "CPU and buses"], ["寄存器与主存", "Registers and memory"], ["取指执行与寄存器传送", "Fetch–execute cycle"], ["中断与响应", "Interrupts"], ["处理器性能", "Processor performance"], ["外设连接与接口", "Peripheral interfaces"], ["汇编器与两遍扫描", "Two-pass assemblers"], ["指令与寻址方式", "Addressing modes"], ["汇编程序跟踪", "Tracing assembly code"], ["移位与按位操作", "Shifts and bitwise operations"], ["操作系统管理", "Operating systems"], ["进程与内存管理", "Process and memory management"], ["实用软件", "Utility software"], ["语言翻译器", "Translators"], ["编译与解释的选择", "Compilers and interpreters"], ["开发环境与调试", "IDEs and debugging"], ["程序库与动态链接", "Libraries and dynamic linking"], ["安全、隐私与完整性", "Security, privacy and integrity"], ["威胁识别与防护", "Threats and safeguards"], ["访问控制与传输安全", "Access and secure transfer"], ["输入校验与核对", "Validation and verification"], ["传输检错", "Transmission errors"], ["职业伦理与行为规范", "Professional ethics"], ["软件许可与版权", "Licensing and copyright"], ["人工智能应用", "Applications of AI"], ["人工智能的影响", "Impact of AI"], ["关系数据库基础", "Relational databases"], ["关系数据库与文件系统", "Databases and files"], ["主键、外键与表关系", "Keys and relationships"], ["实体关系图", "Entity–relationship diagrams"], ["范式判断", "Normal forms"], ["规范化设计", "Normalisation"], ["数据字典与管理工具", "Data dictionaries and tools"], ["数据库安全与完整性", "Database security"], ["SQL 建表与约束", "SQL tables and constraints"], ["SQL 修改表结构", "SQL ALTER TABLE"], ["SQL 记录增删改", "SQL data manipulation"], ["SQL 条件查询与统计", "SQL filters and aggregates"], ["SQL 多表查询", "SQL joins"], ["SQL 分组统计", "SQL grouping"], ["表达式求值", "Expressions"], ["条件分支", "Selection"], ["循环控制", "Loops"], ["累计与统计", "Totals and counters"], ["字符串处理", "String handling"], ["子程序接口", "Subroutine interfaces"], ["参数传递与作用域", "Parameters and scope"], ["输入检查与校验", "Input validation"], ["日期与时间运算", "Dates and times"], ["状态转换图", "State-transition diagrams"], ["模块结构图", "Structure charts"], ["跟踪表", "Trace tables"], ["测试数据与测试计划", "Test data and plans"], ["测试方法", "Testing methods"], ["错误定位与修正", "Finding and fixing errors"], ["开发环境调试", "Debugging tools"], ["程序开发周期", "Development lifecycle"], ["软件维护", "Software maintenance"], ["存储单位换算", "Storage units"], ["十进制转二进制", "Denary to binary"], ["二进制转十六进制", "Binary to hex"], ["BCD 编码", "BCD"], ["反码表示", "Ones’ complement"], ["补码表示", "Two’s complement"], ["读出有符号数", "Read signed values"], ["判断溢出后的值", "Overflow"], ["大写字母编码", "Uppercase codes"], ["由码值找字母", "Decode a character"], ["UTF-8 占用空间", "UTF-8 storage"], ["末尾补位", "Padding"], ["最小色深", "Minimum colour depth"], ["矢量文件大小", "Vector file size"], ["位图文件大小", "Bitmap file size"], ["反推色深", "Calculate colour depth"], ["量化等级", "Quantisation levels"], ["单声道样本数", "Mono sample count"], ["立体声文件大小", "Stereo file size"], ["反推时长", "Recording length"], ["游程编码", "Run-length encoding"], ["游程长度上限", "Maximum run length"], ["字典压缩", "Dictionary coding"], ["节省百分比", "Space saved"], ["综合挑战", "Mixed challenge"], ["其他闪卡", "Other cards"], ["其他", "Other"], ["学生", "Student"], ["第 1 章", "Chapter 1"]]);
  for(const entry of [
    ['初次练习','First attempt'],['小问巩固','Part practice'],['到期考点热身','Review due'],
    ['知识点回练','Topic review'],['最近的挑战答错过','Missed in a recent challenge'],
    ['闪卡标记了还没记住','Flagged in flashcards'],['间隔复习','Spaced review'],['整题','Full question']
  ])labels.set(...entry);
  const matcher=new RegExp(Array.from(labels.keys()).sort((a,b)=>b.length-a.length).join('|'),'g');
  function text(value){
    if(typeof value!=='string')return value;
    return value.replace(matcher,key=>labels.get(key)).replace(/第\s*(\d+)\s*章/g,'Chapter $1').replaceAll('、',', ');
  }
  return Object.freeze({text});
})();
'use strict';
window.SchoolCatalog = {
  mount(api, authenticatedFetch) {
    const el = id => document.getElementById(id);
    const root = el('catalogue');
    if (root.dataset.mounted) return;
    root.dataset.mounted = 'true';
    const base = '/v1/teacher/catalog';
    const pageSize = 25;
    const label = q => window.SchoolNavigation?.describe?.(q).label || 'Past paper question';
    const topic = q => window.CSEnglish.text(q.topic);
    const names = {
      calculation: 'Calculation', comparison: 'Comparison', completion: 'Completion', conversion: 'Conversion',
      definition: 'Definition', description: 'Description', diagram: 'Diagram', evaluation: 'Evaluation',
      explanation: 'Explanation', flowchart: 'Flowchart', identification: 'Identification', justification: 'Justification',
      outline: 'Outline', practical_programming: 'Practical programming', pseudocode: 'Pseudocode', selection: 'Selection',
      short_answer: 'Short answer', state_transition: 'State transition', trace_table: 'Trace table',
      truth_table: 'Truth table', worked_response: 'Show working', written_response: 'Written answer',
      structured_response: 'Structured answer',
    };
    let initialized = false, offset = 0, listVersion = 0, detailVersion = 0, hasNext = false;
    let selected = '', revision = null, imageURL = '';
    const message = value => { el('bank-message').textContent = value; };
    const path = id => base + '/' + encodeURIComponent(id);
    const questions = new Map(), scans = new Map(), topics = new Map();
    // Outstanding writes survive a selection change, even if list() clears the read caches.
    const publishing = new Map();
    // Share pending requests as well as their results within the current catalogue page.
    function cached(cache,id,load,limit = pageSize) {
      if (!cache.has(id)) {
        if (cache.size >= limit) cache.delete(cache.keys().next().value);
        const pending = load().catch(error => {
          if (cache.get(id) === pending) cache.delete(id);
          throw error;
        });
        cache.set(id,pending);
      }
      return cache.get(id);
    }
    function showSelected(id) {
      el('bank-choice').value = id;
      for (const button of el('bank-rows').children) {
        button.setAttribute('aria-current',String(button.value === id));
      }
    }
    function displayRow(q) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'question-link';
      button.value = q.id;
      button.title = label(q)+' · '+topic(q);
      const heading = document.createElement('strong'), meta = document.createElement('small');
      heading.textContent = label(q);
      meta.textContent = q.max_marks+' marks · '+topic(q);
      const icon = document.createElement('i');
      icon.className = 'ti ti-chevron-right';
      icon.setAttribute('aria-hidden','true');
      button.append(heading,meta,icon);
      button.addEventListener('click',()=>detail(q.id));
      return button;
    }

    function report(error) {
      const messages = {401:'Session expired. Sign in again.', 403:'Only a teacher of this class can access this.',
        404:'Question not found or unpublished.', 422:'Check your filters and syllabus codes.',
        503:'The question bank is temporarily unavailable.'};
      message(messages[error.status] || 'Please try again.');
    }
    function clearDetail() {
      detailVersion++;
      selected = '';
      revision = null;
      el('bank-detail').hidden = true;
      el('bank-map').hidden = true;
      el('bank-image').hidden = true;
      el('bank-image').removeAttribute('src');
      if (imageURL) URL.revokeObjectURL(imageURL);
      imageURL = '';
      mappingFocus = null;
      el('bank-show').disabled = false;
      el('bank-show').textContent = 'View original';
      el('bank-topics').value = '';
    }
    let mappingFocus = null;
    function lockMapping() {
      el('bank-publish').disabled = true;
      el('bank-reload-map').disabled = true;
      el('bank-topics').disabled = true;
    }
    function releaseMapping(version) {
      if (version !== detailVersion) return;
      el('bank-reload-map').disabled = false;
      el('bank-topics').disabled = false;
      el('bank-publish').disabled = revision === null;
      // Locking the mapping controls dropped focus to the body.
      if (mappingFocus && document.activeElement === document.body) {
        const target = el(mappingFocus), other = el(mappingFocus === 'bank-publish' ? 'bank-reload-map' : 'bank-publish');
        (target.disabled ? other : target).focus({preventScroll:true});
      }
      mappingFocus = null;
    }
    async function mapping(id, version) {
      revision = null;
      lockMapping();
      el('bank-map-state').textContent = 'Loading mapping…';
      try {
        // Returning to A while its PUT is pending must not fetch the pre-write revision.
        // Even on a conflict, read the current server value for this new selection.
        const pending = publishing.get(id);
        if (pending) await pending.catch(() => {});
        if (version !== detailVersion) return;
        const saved = await cached(topics,id,()=>api(path(id) + '/topics'));
        if (version !== detailVersion) return;
        if (!saved || !Array.isArray(saved.topic_refs) ||
            !Number.isInteger(saved.revision) || saved.revision < 0 ||
            saved.topic_refs.some(ref => typeof ref !== 'string')) {
          topics.delete(id); throw Error('Malformed mapping');
        }
        revision = saved.revision;
        el('bank-topics').value = saved.topic_refs.join(', ');
        const state = saved.topic_refs.length ? 'Published · Revision ' + revision : 'No class topic linked';
        el('bank-map-state').textContent = state + '. Separate codes with commas. Publish with no codes to remove the mapping.';
      } catch (error) {
        if (version === detailVersion) el('bank-map-state').textContent = 'Mapping unavailable. Reload to try again.';
        throw error;
      } finally {
        releaseMapping(version);
      }
    }
    async function detail(id) {
      showSelected(id);
      if (id && id === selected) { message(''); return; }
      clearDetail();
      const version = detailVersion;
      if (!id) return;
      message('Loading question…');
      try {
        const q = await cached(questions,id,()=>api(path(id)));
        if (version !== detailVersion) return;
        if (!q || typeof q !== 'object' || q.id == null ||
            !Array.isArray(q.task_types) ||
            q.task_types.some(t => typeof t !== 'string') ||
            !q.provenance || typeof q.provenance !== 'object' ||
            !q.provenance.qp || typeof q.provenance.qp !== 'object' ||
            !q.provenance.ms || typeof q.provenance.ms !== 'object')
          throw Error('Malformed question detail');
        selected = q.id;
        el('bank-title').textContent = label(q) + ' · ' + q.max_marks + ' marks';
        el('bank-image').alt = 'Original question · '+label(q);
        const review = q.topic_review_state === 'reviewed_exception' ? 'Reviewed exception' : 'Rule-based classification';
        el('bank-info').textContent = [topic(q), q.task_types.map(t => Object.hasOwn(names,t) ? names[t] : t.replaceAll('_',' ')).join(', '),
          'AI marking available', review].join(' · ');
        const p = q.provenance;
        const file = v => typeof v === 'string' ? v : '';
        el('bank-source').textContent = [file(p.qp.file) + (p.qp_page ? ' Page '+p.qp_page+'' : ''),
          file(p.ms.file) + (p.ms_page ? ' Page '+p.ms_page+'' : '')].join(' / ');
        el('bank-prompt').textContent = file(q.prompt);
        el('bank-rubric').textContent = file(q.rubric);
        el('bank-detail').hidden = false;
        el('bank-detail').parentElement.scrollTop = 0;
        el('bank-map').hidden = false;
        message('');
        await mapping(id, version);
      } catch (error) {
        if (version !== detailVersion) return;
        // A malformed detail/mapping must stay retryable: clearing the
        // selection and cache stops the next click on this row from
        // becoming a silent no-op.
        selected = ''; questions.delete(id); topics.delete(id);
        report(error);
      }
    }
    async function list(at, originId = null) {
      const version = ++listVersion;
      // Keep the current page until the next one actually arrives: a failed
      // page load must not blank the catalogue or strand disabled controls.
      const autoSelectVersion = detailVersion;
      el('bank-choice').disabled = true;
      el('bank-next').disabled = el('bank-back').disabled = true;
      // Rows stay clickable otherwise: a question picked mid-load would be
      // cleared by the arriving page and leave the detail pane inconsistent.
      el('bank-rows').querySelectorAll('button').forEach(b => { b.disabled = true; });
      message('Loading…');
      const query = new URLSearchParams({limit:String(pageSize+1), offset:String(at)});
      if (el('bank-paper').value) query.set('paper',el('bank-paper').value);
      if (el('bank-type').value) query.set('task_type',el('bank-type').value);
      try {
        const rows = await api(base + '?' + query);
        if (version !== listVersion) return;
        if (!Array.isArray(rows)) throw Error('Catalogue response was not a list');
        const shown = rows.slice(0,pageSize);
        // Build the new page fully before mutating paging state: a
        // malformed row must leave the old page and its offset intact.
        if (!shown.every(q => q && typeof q === 'object' && q.id != null))
          throw Error('Catalogue response had a malformed row');
        const rowNodes = shown.map(displayRow);
        const options = shown.map(q => new Option(label(q)+' · '+topic(q)+' · '+q.max_marks+' marks',q.id));
        questions.clear(); scans.clear(); topics.clear();
        // A question found by ID while this page was loading must not be
        // silently cleared by the arriving list.
        if (autoSelectVersion === detailVersion) clearDetail();
        offset = at;
        hasNext = rows.length > pageSize;
        el('bank-rows').replaceChildren(...rowNodes);
        el('bank-rows').scrollTop = 0;
        el('bank-choice').replaceChildren(...options);
        el('bank-choice').disabled = !shown.length;
        el('bank-next').disabled = !hasNext;
        el('bank-back').disabled = offset === 0;
        if (originId && document.activeElement === document.body) {
          const target = el(originId), other = el(originId === 'bank-next' ? 'bank-back' : 'bank-next');
          (target.disabled ? other : target).focus({preventScroll:true});
        }
        el('bank-range').textContent = shown.length ? (at+1)+'–'+(at+shown.length) : '0 results';
        if (autoSelectVersion !== detailVersion) {
          showSelected(selected);
        } else if (shown.length) {
          await detail(shown[0].id);
        } else {
          message('No questions match these filters.');
        }
        return true;
      } catch (error) {
        if (version !== listVersion) return;
        // Restore the previous page's controls so the teacher can retry
        // paging or pick another question instead of starting over.
        el('bank-choice').disabled = !el('bank-choice').children.length;
        el('bank-rows').querySelectorAll('button').forEach(b => { b.disabled = false; });
        el('bank-next').disabled = !hasNext;
        el('bank-back').disabled = offset === 0;
        if (originId && document.activeElement === document.body) {
          const target = el(originId), other = el(originId === 'bank-next' ? 'bank-back' : 'bank-next');
          (target.disabled ? other : target).focus({preventScroll:true});
        }
        report(error);
        return false;
      }
    }
    let openVersion = 0;
    async function open() {
      const version = ++openVersion;
      try {
        const stats = await api(base+'/summary');
        if (version !== openVersion) return;
        const count=v=>Number.isFinite(v)&&v>=0?String(Math.floor(v)):'—';
        el('bank-count').textContent = count(stats?.paired_papers)+' papers · '+count(stats?.questions)+' questions with AI marking';
        const filter = el('bank-type'), prior = filter.value;
        filter.replaceChildren(new Option('All types',''), ...Object.keys(names).sort().map(key =>
          new Option(names[key],key)));
        filter.value = prior;
        // Only mark initialized once a page actually loaded, so reopening
        // after a failed first load retries instead of showing a blank bank.
        initialized = await list(0);
      } catch (error) { if (version === openVersion) report(error); }
    }
    root.addEventListener('toggle', () => { if (root.open && !initialized) open(); });
    el('bank-refresh').addEventListener('click',open);
    el('bank-paper').addEventListener('change',() => list(0));
    el('bank-type').addEventListener('change',() => list(0));
    el('bank-back').addEventListener('click',() => list(Math.max(0,offset-pageSize),'bank-back'));
    el('bank-next').addEventListener('click',() => list(offset+pageSize,'bank-next'));
    el('bank-choice').addEventListener('change',() => detail(el('bank-choice').value));
    el('bank-find').addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.isComposing||e.keyCode===229))e.preventDefault();});
    el('bank-find').addEventListener('submit',event => {
      event.preventDefault();
      const id = el('bank-id').value.normalize('NFKC').trim().toLowerCase().replace(/_q0+(\d+)$/, '_q$1');
      if (!/^9618_[sw][0-9]{2}_[1-4][1-3]_q[1-9][0-9]?$/.test(id)) {
        message('Enter a full 9618 question ID, e.g. 9618_s22_13_q1.');
        return;
      }
      el('bank-choice').value = id;
      detail(id);
    });
    el('bank-show').addEventListener('click',async () => {
      const version = detailVersion;
      if (!selected) return;
      const img = el('bank-image'), button = el('bank-show');
      if (imageURL) {
        img.hidden = !img.hidden;
        button.textContent = img.hidden ? 'View original' : 'Hide original';
        return;
      }
      button.disabled = true;
      try {
        const blob = await cached(scans,selected,async () => {
          const response = await authenticatedFetch(path(selected)+'/image');
          if (!response.ok) throw Object.assign(Error(),{status:response.status});
          const value = await response.blob();
          if (value.type !== 'image/png') throw Error();
          return value;
        },4);
        if (version !== detailVersion) return;
        imageURL = URL.createObjectURL(blob);
        img.src = imageURL; img.hidden = false;
        button.textContent = 'Hide original';
        message('');
      } catch (error) { if (version === detailVersion) report(error); }
      finally {
        if (version === detailVersion) {
          button.disabled = false;
          if (document.activeElement === document.body) button.focus({preventScroll:true});
        }
      }
    });
    el('bank-image').addEventListener('keydown',event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.currentTarget.click();
      }
    });
    el('bank-reload-map').addEventListener('click',async () => {
      if (el('bank-publish').disabled && revision !== null) return;
      if (!selected || el('bank-reload-map').disabled) return;
      topics.delete(selected);
      mappingFocus = 'bank-reload-map';
      const version = detailVersion;
      try { await mapping(selected,version); if (version === detailVersion) message(''); }
      catch (error) { if (version === detailVersion) report(error); }
    });
    el('bank-map').addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.isComposing||e.keyCode===229))e.preventDefault();});
    el('bank-map').addEventListener('submit',async event => {
      event.preventDefault();
      if (!selected || revision === null || el('bank-publish').disabled) return;
      const version = detailVersion, expected = revision, id = selected;
      const refs = el('bank-topics').value.normalize('NFKC').trim().split(/[，,\s]+/).filter(Boolean);
      if (refs.length > 12 || new Set(refs).size !== refs.length ||
          refs.some(code => !/^9618\/(?:[1-9]|1[0-9]|20)(?:\.[1-9][0-9]?){0,2}$/.test(code))) {
        message('Use up to 12 distinct codes, e.g. 9618/1.2.');
        return;
      }
      mappingFocus = 'bank-publish';
      lockMapping();
      topics.delete(id);
      try {
        const pending = api(path(id)+'/topics','PUT',{expected_revision:expected,topic_refs:refs});
        publishing.set(id,pending);
        const saved = await pending;
        topics.delete(id);
        if (version !== detailVersion) return;
        if (!saved || !Number.isInteger(saved.revision) || saved.revision < 0 ||
            !Array.isArray(saved.topic_refs) ||
            saved.topic_refs.some(ref => typeof ref !== 'string')) {
          revision = null;
          message('This mapping has changed. Reload before editing.');
          return;
        }
        revision = saved.revision;
        el('bank-topics').value = saved.topic_refs.join(', ');
        el('bank-map-state').textContent = 'Revision '+revision+' · '+(refs.length ? 'Mapping published' : 'Mapping removed');
        message('');
      } catch (error) {
        if (version !== detailVersion) return;
        if (error.status === 409) {
          revision = null;
          message('This mapping has changed. Reload before editing.');
        } else report(error);
      } finally {
        publishing.delete(id);
        releaseMapping(version);
      }
    });
  }
};
