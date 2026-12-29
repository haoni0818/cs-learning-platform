// Keep class acknowledgements separate from private accounts. Link only verified PRs.
(() => {
  'use strict';
  const credits = [
    {alias:window.PaperCardPack.author, handle:'ElizabethZHAO', contribution:'Thank you, Jiachen, for writing 380 Paper 3 flashcard drafts. You gave classmates a way to practise recalling key ideas from Chapters 13–17, one card at a time.', pr:1},
    {alias:window.AnswerEditors?.contributor||'Jenny Jia · Class of 2028', avatar:window.AnswerEditors?.contributorAvatar, contribution:'Thank you, Jenny, for giving classmates a place to keep notes and tools to fill gaps, match items and write pseudocode. Teachers can try the questions before publishing them.', pr:2},
  ];
  if (!credits.length || typeof document === 'undefined') return;
  const footer = document.querySelector('body > footer');
  if (!footer) return;

  function add(parent, tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    parent.append(node);
    return node;
  }

  const button = add(footer, 'button', 'Contributors');
  footer.style.columnGap = '1rem';
  button.type = 'button';
  button.setAttribute('aria-haspopup', 'dialog');
  button.onclick = () => {
    const dialog = add(document.body, 'dialog');
    dialog.setAttribute('aria-labelledby', 'contributors-title');
    const head = add(dialog, 'div', '', 'profile-title');
    add(head, 'h2', 'Contributors').id = 'contributors-title';
    const close = add(head, 'button', '', 'close-profiles');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close contributors');
    close.onclick = () => dialog.close();
    for (const {alias, handle, avatar, contribution, pr} of credits) {
      const item = add(dialog, 'section', '', 'worked');
      const profile = handle && window.ClassGarden?.credit(handle);
      const title = add(item, 'strong', [alias, handle && '@' + handle].filter(Boolean).join(' · '), avatar && 'sd-contributor');
      if (avatar) title.prepend(avatar(48));
      if (profile?.nickname) {
        const badge=add(item,'div','Verified · '+profile.nickname,'sd-contributor');
        badge.prepend(window.ClassProfile.avatar(profile.avatar,28));
      }
      add(item, 'p', contribution);
      if (!Number.isSafeInteger(pr) || pr < 1) continue;
      const link = add(item, 'a', 'View pull request #' + pr + ' ↗', 'exit');
      link.style.display = 'inline-block';
      link.style.paddingBlock = '12px';
      link.href = 'https://github.com/haoni0818/cs-learning-platform/pull/' + pr;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    dialog.onclose = () => dialog.remove();
    dialog.showModal();
  };
})();
