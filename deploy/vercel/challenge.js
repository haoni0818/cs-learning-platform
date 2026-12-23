'use strict';

// Keep both banks in their published order. A link carries a bank number,
// skill, variant and hint choice. It never carries sender or answer data.
window.PeerQuestion = (() => {
  const site = 'https://haoni0818.github.io/cs-learning-platform/';
  const prefix = '#challenge/';
  const approach = [
    // Number systems
    'A kB holds 1,000 bytes. A KiB holds 1,024. How many extra bytes does each block contribute?',
    'Divide by two repeatedly. Read the remainders backwards and pad on the left to eight bits.',
    'Read each half of the byte using the weights 8, 4, 2, 1. After 9, the hex digits continue with A.',
    'Write 8, 4, 2, 1 above each half of the byte. Fit one decimal digit in each half.',
    // Signed integers
    'Ignore the minus sign and subtract the positive number from 255. Write the result in eight bits.',
    'Start with the positive byte. From the right, copy up to and including the first 1. Flip all bits to its left.',
    'Read the byte as unsigned first. A leading 1 here means you then subtract 256.',
    'Add the two values. How far short of 256 is the sum? Give that distance a minus sign.',
    // Character encoding
    'Capital A has code 65. Add the number of steps from A to the target letter, then convert to seven bits.',
    'Subtract 96 from the code to find the position in the alphabet. Count the first letter as 1.',
    'Allow one byte per character first. Add two more bytes for each Chinese character in this label.',
    'Multiply the number of codes by seven bits. Divide by eight and round up to a whole byte.',
    // Images
    'Find the smallest power of two that covers all the colours. Its exponent gives the bit depth.',
    'Each circle needs three numbers and one RGB fill. Multiply their combined size by the circle count, then add the header.',
    'Find width × height × bits per pixel. Divide by eight before adding the header bytes.',
    'Subtract the header in bytes. Multiply the remaining bytes by eight, then divide by the number of pixels.',
    // Sound sampling
    'Each binary pattern represents one level. Count all possible patterns, including all zeros.',
    'Use just the left channel. Multiply the rate in kHz by the time in ms. The factors of 1,000 cancel.',
    'Multiply the rate in kHz by the time in ms, two channels and the bits per sample. Convert the total bits to bytes.',
    'Multiply the size in kB by eight. Divide by the bits per sample and then by the rate in kHz.',
    // Data compression
    'Count colour changes and add one for the opening run. Allow two bytes per run.',
    'Divide the number of pixels by the maximum count per byte and round up to a whole byte.',
    'Each occurrence saves the word length minus one byte. Subtract the cost of storing the word and code once.',
    'Find the percentage left after compression, then subtract it from 100%.',
  ];

  // One alternative strategy for all four scenarios in each network skill.
  // Every topic reserves the fourth skill ID for future use.
  const networkHints = [
    [
      'Draw the area served by the network in question. Where are its outer limits?',
      'List what each person needs to do. Which shared resource could handle that job?',
      'Follow the connection from the device to the provider. What has to work beyond the local network?',
    ],
    [
      'Draw an arrow for the request. What role does each end play in this exchange?',
      'Imagine unplugging one peer. Which files and permissions would still be available elsewhere?',
      'Follow one calculation. Which processor does the work, and what crosses the network?',
    ],
    [
      'Sketch the cable and both ends. What happens to the signal along the way?',
      'Draw one line per cable. Trace a route between working devices after the fault.',
      'List each pair of neighbours once. Does the question concern one device or the whole network?',
    ],
    [
      'Follow a frame in and out. What can a device learn by reading its addresses?',
      'Draw the first link. What needs to be present at each end?',
      'Mark the final destination and the next stop. Which part of the journey matters here?',
    ],
    [
      'Follow a signal from port to port. What conditions does the cable have to handle?',
      'Picture the radio link. What changes as devices move or more users join?',
      'Sketch the route taken by a signal. Consider the distance and time involved.',
    ],
    [
      'Mark the moment a station starts sending. What matters just before and just after that moment?',
      'Trace the signals as they travel. Could they meet on the same channel?',
      'Draw a timeline for each sender from the failed transmission to the next attempt.',
    ],
    [
      'Distinguish the digits used for display from the bits each group represents.',
      'Where can the address be used? How is it assigned? Consider these separately.',
      'Mark the bits shared by devices on the same subnet. Which bits are left?',
    ],
    [
      'Who can use the infrastructure, and who can open or edit a file on it?',
      'List the resources needed and how long each is used. Where is the limit?',
      'Which copy would still be usable after the problem? Check where and when it was saved.',
    ],
    [
      'Trace the request from application to server. What does the underlying network provide?',
      'Put the steps in order from choosing a site to requesting one page on it.',
      'Sketch two timelines for data arriving and playback. What has reached the player so far?',
    ],
  ];

  const valid = (n,limit) => Number.isInteger(n) && n>=0 && n<limit;
  const text = value => typeof value==='string' && value.trim().length>0;
  const size = skill => skill>=24 ? 4 : skill===0 || skill===16 ? 9 : 16;
  const allowed = (skill,index,style) =>
    valid(skill,60) && valid(index,size(skill)) && valid(style,2) &&
    (skill<24 || (skill%4<3 && window.GuestNetworks?.topics?.length===9));

  function choice(item) {
    const {options,key,answer}=item;
    return item.format==='choice' && Array.isArray(options) && options.length===3 &&
      [...options].every(text) && new Set(options).size===3 && valid(key,3) && options[key]===answer;
  }

  function get(topics,skill,index,style) {
    if (!allowed(skill,index,style)) return null;
    const unit = topics?.[Math.floor(skill/4)]?.skills?.[skill%4];
    const item = unit?.items?.[index];
    if (!item || ![unit.name,item.prompt,item.hint,item.answer,item.explanation].every(text)) return null;
    if (skill>=24 ? !choice(item) : item.format==='choice') return null;
    const alternative = skill<24 ? approach[skill] : networkHints[Math.floor(skill/4)-6][skill%4];
    return {skill,index,style,name:unit.name,item,hint:style===0 ? item.hint : alternative};
  }

  function options(topics,skill,exclude) {
    const source = get(topics,skill,exclude,0);
    if (!source) return [];
    const choices = [];
    for (let i=0; i<size(skill); i++) {
      const next = get(topics,skill,i,0);
      if (next && next.item.prompt!==source.item.prompt) choices.push(i);
    }
    return choices;
  }

  function url(challenge) {
    if (!challenge) return null;
    const {skill,index,style} = challenge;
    if (!allowed(skill,index,style)) return null;
    return site+prefix+(skill<24 ? '1/' : '2/')+skill+'/'+index+'/'+style;
  }

  function parse(topics,hash) {
    if (typeof hash!=='string' || !hash.startsWith(prefix)) return null;
    const parts = /^[12]\/([0-9]{1,2})\/([0-9]{1,2})\/([01])$/.exec(hash.slice(prefix.length));
    if (!parts) return null;
    const question = get(topics,Number(parts[1]),Number(parts[2]),Number(parts[3]));
    // The generated URL also pins each skill to its own bank prefix.
    return question && site+hash===url(question) ? question : null;
  }

  return Object.freeze({options,get,url,parse});
})();
