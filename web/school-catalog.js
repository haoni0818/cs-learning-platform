'use strict';
window.SchoolCatalog = {
  mount(api, authenticatedFetch) {
    const el = id => document.getElementById(id);
    const root = el('catalogue');
    if (root.dataset.mounted) return;
    root.dataset.mounted = 'true';
    const base = '/v1/teacher/catalog';
    const pageSize = 25;
    const names = {
      calculation: '计算', comparison: '比较', completion: '填空', conversion: '转换',
      definition: '定义', description: '描述', diagram: '绘图', evaluation: '评价',
      explanation: '解释', flowchart: '流程图', identification: '识别', justification: '论证',
      outline: '概述', practical_programming: '上机编程', pseudocode: '伪代码', selection: '选择',
      short_answer: '简答', state_transition: '状态转移', trace_table: '跟踪表',
      truth_table: '真值表', worked_response: '展示推导', written_response: '书面作答',
      structured_response: '结构化作答',
    };
    let initialized = false, offset = 0, listVersion = 0, detailVersion = 0;
    let selected = '', revision = null, imageURL = '';
    const message = value => { el('bank-message').textContent = value; };
    const path = id => base + '/' + encodeURIComponent(id);
    const questions = new Map(), scans = new Map(), topics = new Map();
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
      button.title = q.id+' · '+q.topic;
      const heading = document.createElement('strong'), meta = document.createElement('small');
      heading.textContent = window.SchoolNavigation?.describe?.(q).label || q.id;
      meta.textContent = q.max_marks+' 分 · '+q.topic;
      const icon = document.createElement('i');
      icon.className = 'ti ti-chevron-right';
      icon.setAttribute('aria-hidden','true');
      button.append(heading,meta,icon);
      button.addEventListener('click',()=>detail(q.id));
      return button;
    }

    function report(error) {
      const messages = {401:'访问令牌已失效，请重新登录。', 403:'需要本班教师权限。',
        404:'未找到此题或该题尚未发布。', 422:'请核对题库筛选条件或大纲编码。',
        503:'学校题库暂不可用，可稍后刷新。'};
      message(messages[error.status] || '请求未完成，请重试。');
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
      el('bank-show').disabled = false;
      el('bank-show').textContent = '查看原题图';
      el('bank-topics').value = '';
    }
    async function mapping(id, version) {
      revision = null;
      el('bank-publish').disabled = true;
      el('bank-map-state').textContent = '正在读取本班映射…';
      const saved = await cached(topics,id,()=>api(path(id) + '/topics'));
      if (version !== detailVersion) return;
      revision = saved.revision;
      el('bank-topics').value = saved.topic_refs.join(', ');
      el('bank-publish').disabled = false;
      const state = saved.topic_refs.length ? '已发布 · 修订 ' + revision : '当前未关联本班主题';
      el('bank-map-state').textContent = state + '。多个编码用逗号分隔，留空发布可撤回。';
    }
    async function detail(id) {
      showSelected(id);
      if (id && id === selected) { message(''); return; }
      clearDetail();
      const version = detailVersion;
      if (!id) return;
      message('正在读取题目…');
      try {
        const q = await cached(questions,id,()=>api(path(id)));
        if (version !== detailVersion) return;
        selected = q.id;
        el('bank-title').textContent = q.id + ' · ' + q.max_marks + ' 分';
        const review = q.topic_review_state === 'reviewed_exception' ? '来源库例外复核' : '来源库规则分类';
        el('bank-info').textContent = [q.topic, q.task_types.map(t => names[t] || t).join('、'),
          '支持 AI 批改', review].join(' · ');
        const p = q.provenance;
        el('bank-source').textContent = [p.qp.file + (p.qp_page ? ' 第 '+p.qp_page+' 页' : ''),
          p.ms.file + (p.ms_page ? ' 第 '+p.ms_page+' 页' : '')].join(' / ');
        el('bank-prompt').textContent = q.prompt;
        el('bank-rubric').textContent = q.rubric;
        el('bank-detail').hidden = false;
        el('bank-detail').parentElement.scrollTop = 0;
        el('bank-map').hidden = false;
        message('');
        await mapping(id, version);
      } catch (error) { if (version === detailVersion) report(error); }
    }
    async function list(at) {
      const version = ++listVersion;
      questions.clear(); scans.clear(); topics.clear();
      el('bank-rows').replaceChildren();
      clearDetail();
      const autoSelectVersion = detailVersion;
      el('bank-choice').replaceChildren();
      el('bank-choice').disabled = true;
      el('bank-next').disabled = el('bank-back').disabled = true;
      el('bank-range').textContent = '';
      message('正在读取目录…');
      const query = new URLSearchParams({limit:String(pageSize+1), offset:String(at)});
      if (el('bank-paper').value) query.set('paper',el('bank-paper').value);
      if (el('bank-type').value) query.set('task_type',el('bank-type').value);
      try {
        const rows = await api(base + '?' + query);
        if (version !== listVersion) return;
        const shown = rows.slice(0,pageSize);
        offset = at;
        el('bank-rows').replaceChildren(...shown.map(displayRow));
        el('bank-rows').scrollTop = 0;
        el('bank-choice').replaceChildren(...shown.map(q => new Option(q.id + ' · '+q.topic+' · '+q.max_marks+' 分',q.id)));
        el('bank-choice').disabled = !shown.length;
        el('bank-next').disabled = rows.length <= pageSize;
        el('bank-back').disabled = offset === 0;
        el('bank-range').textContent = shown.length ? (at+1)+'–'+(at+shown.length) : '0 道';
        if (autoSelectVersion !== detailVersion) {
          showSelected(selected);
        } else if (shown.length) {
          await detail(shown[0].id);
        } else {
          message('当前筛选条件下没有题目。');
        }
      } catch (error) { if (version === listVersion) report(error); }
    }
    async function open() {
      try {
        const stats = await api(base+'/summary');
        el('bank-count').textContent = stats.paired_papers+' 套试卷 · '+stats.questions+' 道大题均支持 AI 批改';
        const filter = el('bank-type'), prior = filter.value;
        filter.replaceChildren(new Option('全部类型',''), ...Object.keys(names).sort().map(key =>
          new Option(names[key],key)));
        filter.value = prior;
        initialized = true;
        await list(0);
      } catch (error) { report(error); }
    }
    root.addEventListener('toggle', () => { if (root.open && !initialized) open(); });
    el('bank-refresh').addEventListener('click',open);
    el('bank-paper').addEventListener('change',() => list(0));
    el('bank-type').addEventListener('change',() => list(0));
    el('bank-back').addEventListener('click',() => list(Math.max(0,offset-pageSize)));
    el('bank-next').addEventListener('click',() => list(offset+pageSize));
    el('bank-choice').addEventListener('change',() => detail(el('bank-choice').value));
    el('bank-find').addEventListener('submit',event => {
      event.preventDefault();
      const id = el('bank-id').value.trim().toLowerCase();
      if (!/^9618_[sw][0-9]{2}_[1-4][1-3]_q[1-9][0-9]?$/.test(id)) {
        message('请输入完整的 9618 题号，例如 9618_s22_13_q1。');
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
        button.textContent = img.hidden ? '查看原题图' : '收起原题图';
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
        button.textContent = '收起原题图';
        message('');
      } catch (error) { if (version === detailVersion) report(error); }
      finally { if (version === detailVersion) button.disabled = false; }
    });
    el('bank-image').addEventListener('keydown',event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.currentTarget.click();
      }
    });
    el('bank-reload-map').addEventListener('click',async () => {
      topics.delete(selected);
      const version = detailVersion;
      try { await mapping(selected,version); if (version === detailVersion) message(''); }
      catch (error) { if (version === detailVersion) report(error); }
    });
    el('bank-map').addEventListener('submit',async event => {
      event.preventDefault();
      if (!selected || revision === null) return;
      const version = detailVersion, expected = revision, id = selected;
      const refs = el('bank-topics').value.trim().split(/[，,\s]+/).filter(Boolean);
      if (refs.length > 12 || new Set(refs).size !== refs.length ||
          refs.some(code => !/^9618\/(?:[1-9]|1[0-9]|20)(?:\.[1-9][0-9]?){0,2}$/.test(code))) {
        message('最多可填 12 个不同的大纲编码，例如 9618/1.2。');
        return;
      }
      el('bank-publish').disabled = true;
      topics.delete(id);
      try {
        const saved = await api(path(id)+'/topics','PUT',{expected_revision:expected,topic_refs:refs});
        topics.delete(id);
        if (version !== detailVersion) return;
        revision = saved.revision;
        el('bank-topics').value = saved.topic_refs.join(', ');
        el('bank-map-state').textContent = '修订 '+revision+' · '+(refs.length ? '本班映射已发布' : '本班映射已撤回');
        message('');
      } catch (error) {
        if (version !== detailVersion) return;
        if (error.status === 409) {
          revision = null;
          message('此题映射已更新，请重新载入映射后再编辑。');
        } else report(error);
      } finally {
        if (version === detailVersion) el('bank-publish').disabled = revision === null;
      }
    });
  }
};
