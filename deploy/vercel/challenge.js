'use strict';

// Version 1 addresses the original six topics in build_vercel.bank(). Keep
// the item order stable. A link carries three choices and no sender state.
window.PeerQuestion = (() => {
  const site = 'https://haoni0818.github.io/cs-learning-platform/';
  const prefix = '#challenge/1/';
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

  const valid = (n,limit) => Number.isInteger(n) && n>=0 && n<limit;
  const size = skill => skill===0 || skill===16 ? 9 : 16;
  const allowed = (skill,index,style) =>
    valid(skill,approach.length) && valid(index,size(skill)) && valid(style,2);

  function get(topics,skill,index,style) {
    if (!allowed(skill,index,style)) return null;
    const unit = topics?.[Math.floor(skill/4)]?.skills?.[skill%4];
    const item = unit?.items?.[index];
    if (!item || ![unit.name,item.prompt,item.hint,item.answer,item.explanation].every(
      text => typeof text==='string' && text.length)) return null;
    return {skill,index,style,name:unit.name,item,hint:style===0 ? item.hint : approach[skill]};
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
    return allowed(skill,index,style) ? site+prefix+skill+'/'+index+'/'+style : null;
  }

  function parse(topics,hash) {
    if (typeof hash!=='string' || !hash.startsWith(prefix)) return null;
    const parts = /^([0-9]{1,2})\/([0-9]{1,2})\/([01])$/.exec(hash.slice(prefix.length));
    if (!parts) return null;
    const question = get(topics,Number(parts[1]),Number(parts[2]),Number(parts[3]));
    return question && site+hash===url(question) ? question : null;
  }

  return Object.freeze({options,get,url,parse});
})();
