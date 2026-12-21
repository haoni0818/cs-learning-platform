const base = '/v1/teacher/park/ideas';
const labels = { pending: 'To review', published: 'In the park', hidden: 'Hidden', rejected: 'Rejected' };
const css = `
.park-review{border-top:1px solid #d8d9c9;padding:20px 3px 12px;min-width:0}
.park-review .pr-top,.park-review .pr-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.park-review .pr-top{justify-content:space-between}
.park-review .pr-tag{font-size:12px;font-weight:700;letter-spacing:1.2px;color:#53724f;text-transform:uppercase}
.park-review h2{font-size:clamp(26px,2.2vw,34px);margin-bottom:4px}
.park-review .pr-card{background:#fffdf7;border:1px solid #dedecf;padding:20px 22px;border-radius:18px;margin-top:12px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px 6%;align-items:center}
.park-review .pr-brief{font:normal 23px/1.32 Georgia,serif;overflow-wrap:anywhere;white-space:pre-wrap;margin:5px 0}
.park-review .pr-note,.park-review .pr-info{font-size:14px;color:#54654f;line-height:1.5}
.park-review .pr-info{margin-top:12px;max-width:78ch}
.park-review .pr-info summary{font-size:14px;margin-top:0;color:#2e6046}
.park-review .pr-info p{margin-top:6px}
.park-review .pr-row{gap:6px}
.park-review .pr-row + .pr-note,.park-review .pr-note + .pr-row{margin-top:8px}
.park-review button{min-height:40px}
.park-review button:not(.primary){padding:7px 10px;font-size:14px;border-radius:10px}
.park-review button:not(.primary):hover{background:#eeefe4}
.park-review .pr-warn{color:#943f28}
.park-review .pr-status:not(:empty){font-size:14px;color:#216344;margin-top:9px}
.park-review .pr-status[data-error]{color:#943f28}
.park-review :disabled{cursor:default}
@media(max-width:760px){
  .park-review .pr-card{display:block;padding:16px}
  .park-review .pr-brief{font-size:21px;margin-bottom:15px}
  .park-review .pr-top{gap:6px}
  .park-review button,.park-review select{min-height:44px}
}
`;

function element(parent, tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  parent.append(node);
  return node;
}

function button(parent, label, click, style) {
  const control = element(parent, 'button', label, style);
  control.type = 'button';
  control.onclick = click;
  return control;
}

async function request(path = '', file) {
  const headers = { 'X-CS-Workspace': 'teacher' };
  if (file) headers['Content-Type'] = 'application/octet-stream';
  const response = await fetch(base + path, {
    method: path ? 'POST' : 'GET', headers, body: file,
    mode: 'same-origin', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
  });
  if (!response.ok) throw new Error(String(response.status));
  if (!path) return (await response.json()).items;
}

export async function curate({ mount, preview, clear }) {
  const panel = document.createElement('section');
  panel.className = 'park-review';
  panel.setAttribute('aria-label', 'Teacher park review');
  mount.replaceChildren(panel);
  element(panel, 'style', css);
  const top = element(panel, 'div', '', 'pr-top');
  const heading = element(top, 'div');
  element(heading, 'div', 'Teacher · Local workspace', 'pr-tag');
  element(heading, 'h2', 'Park ideas');
  const toolbar = element(top, 'div', '', 'pr-row');
  const filter = element(toolbar, 'select');
  filter.setAttribute('aria-label', 'Filter ideas by status');
  const filters = Object.entries(labels).map(([key, text]) => {
    const option = element(filter, 'option', text);
    option.value = key;
    return option;
  });
  const pane = element(panel, 'div');
  const notice = element(panel, 'p', '', 'pr-status');
  notice.setAttribute('role', 'status');
  element(panel, 'p', 'This computer only. No student text goes to Meshy. This page makes no paid calls.', 'pr-info');
  const help = element(panel, 'details', '', 'pr-info');
  element(help, 'summary', 'Prepare a model in Meshy');
  element(help, 'p', 'Write a new, anonymous art brief in your own words. Leave out names, school details and quotations. Never paste the student’s text into another service.');
  element(help, 'p', 'With approval for any external processing and cost, use the local Meshy workbench to generate the model. Download a self-contained, uncompressed GLB with embedded PNG or JPEG textures. Check the model and its metadata for identifying details before sharing.');

  let items = [], index = 0, candidate = null, busy = false;

  function message(text, error = false) {
    notice.toggleAttribute('data-error', error);
    notice.textContent = text;
  }

  function discard() {
    if (candidate) clear();
    candidate = null;
  }

  async function run(text, task) {
    if (busy) return;
    busy = true;
    message(text);
    const controls = Array.from(panel.querySelectorAll('button,select,input'));
    for (const control of controls) control.disabled = true;
    try {
      await task();
    } finally {
      busy = false;
      for (const control of controls) control.disabled = false;
    }
  }

  async function reload(done = '') {
    discard();
    pane.replaceChildren();
    try {
      items = await request();
      render();
      message(done);
    } catch {
      items = [];
      message((done ? done + ' ' : '') + 'Could not load ideas. Check teacher access and refresh.', true);
    }
  }

  function submit(item, action) {
    if (busy || (action === 'publish' && !candidate)) return;
    const done = { reject: 'Idea rejected.', publish: 'Model published to the class park.', hide: 'Model hidden from the class.' };
    return run('Saving…', async () => {
      try {
        await request('/' + encodeURIComponent(item.id) + '/' + action,
          action === 'publish' ? candidate : undefined);
      } catch (error) {
        if (error.message === '409') {
          await reload('The list changed or the park is full. Check the latest ideas.');
        } else if (['400', '413', '415', '422'].includes(error.message) && action === 'publish') {
          message('The file was declined. Check the GLB format, size and textures, then choose a new file.', true);
        } else {
          message('Could not confirm this change. Refresh to check its status.', true);
        }
        return;
      }
      await reload(done[action]);
    });
  }

  function move(next) {
    if (busy) return;
    discard();
    index = next;
    message('');
    render();
  }

  function choose(file) {
    if (!file || busy) return;
    if (!/\.glb$/i.test(file.name) || file.size < 32 || file.size > 12 * 1024 * 1024) {
      message('Choose a self-contained GLB file up to 12 MiB.', true);
      return;
    }
    return run('Opening the model in the park…', async () => {
      try {
        // Publish exactly the bytes shown, without sending the local filename.
        const model = new File([await file.arrayBuffer()], 'exhibit.glb', { type: 'model/gltf-binary' });
        await preview(model);
        candidate = model;
        render();
        message('Preview ready above. Only you can see it until you publish.');
      } catch {
        clear();
        candidate = null;
        message('Preview failed. Choose an uncompressed GLB with embedded PNG or JPEG textures.', true);
      }
    });
  }

  function render(confirming = false) {
    pane.replaceChildren();
    for (const option of filters) {
      const count = items.filter(item => item.status === option.value).length;
      option.textContent = labels[option.value] + ' (' + count + ')';
    }
    const list = items.filter(item => item.status === filter.value);
    index = Math.max(0, Math.min(index, list.length - 1));
    const item = list[index];
    if (!item) {
      element(pane, 'p', filter.value === 'pending' ? 'All caught up. New ideas will appear here.' : 'No ideas in this view.', 'pr-info');
      return;
    }
    const card = element(pane, 'div', '', 'pr-card');
    const copy = element(card, 'div');
    const nav = element(copy, 'div', '', 'pr-row');
    element(nav, 'span', 'Idea ' + (index + 1) + ' of ' + list.length, 'pr-tag');
    if (list.length > 1) {
      button(nav, '←', () => move((index + list.length - 1) % list.length)).setAttribute('aria-label', 'Previous idea');
      button(nav, '→', () => move((index + 1) % list.length)).setAttribute('aria-label', 'Next idea');
    }
    const brief = element(copy, 'p', item.brief, 'pr-brief');
    brief.dir = 'auto';
    const actions = element(card, 'div');
    const row = element(actions, 'div', '', 'pr-row');
    const note = text => element(actions, 'p', text, 'pr-note');
    const published = item.status === 'published';
    if (confirming) {
      button(row, published ? 'Confirm hide' : 'Confirm rejection',
        () => submit(item, published ? 'hide' : 'reject'), 'pr-warn');
      button(row, 'Cancel', () => render());
      note(published ? 'The class will no longer see this model.' : 'This will close the idea without publishing a model.');
    } else if (published) {
      button(row, 'Hide from class', () => render(true), 'pr-warn');
      if (Number.isInteger(item.slot)) note('Exhibit ' + (item.slot + 1) + ' · Visible to the class');
    } else if (item.status === 'rejected') {
      note('This idea was rejected. The student can submit a new idea.');
    } else if (candidate) {
      button(row, 'Publish to park', () => submit(item, 'publish'), 'primary');
      button(row, 'Discard preview', () => move(index));
      note('Only the model will be shared with the class.');
    } else {
      const file = element(row, 'input');
      file.type = 'file';
      file.accept = '.glb,model/gltf-binary';
      file.hidden = true;
      file.onchange = () => {
        const selected = file.files[0];
        file.value = '';
        choose(selected);
      };
      button(row, 'Preview a GLB', () => file.click(), 'primary');
      if (item.status === 'pending') button(row, 'Reject idea', () => render(true), 'pr-warn');
      note(item.status === 'hidden'
        ? 'Preview a new GLB up to 12 MiB to publish this idea again.'
        : 'One self-contained file up to 12 MiB. Preview before publishing.');
    }
  }

  filter.onchange = () => move(0);
  button(toolbar, 'Refresh', () => run('Checking ideas…', () => reload()));
  await run('Checking ideas…', () => reload());
}
