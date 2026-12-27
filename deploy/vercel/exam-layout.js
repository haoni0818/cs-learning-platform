'use strict';

// Presentation of authored exercises only. See docs/EXAM_STYLE.md for the
// corresponding paper parts. Keep bank keys, shared prompts and marking raw.
window.ExamLayout=(()=>{
  const compact=s=>s.replaceAll(' ','');
  const hex=bits=>'Convert the unsigned binary integer into hexadecimal. Give two digits.\n'+compact(bits);
  const bcd=bits=>'Convert the following Binary Coded Decimal (BCD) value into denary.\n'+compact(bits);
  const signed=bits=>'Convert the following 12-bit two’s complement integer into denary.\n'+compact(bits);
  function stem(text){
    // These anchored templates also identify the Week 1 practice versions.
    // The two signed conversions have different original placements.
    if(typeof text!=='string')return '';
    const question=text
      .replace(/^(?:Write|Convert) the (?:(?:binary|unsigned) )?byte ([01]{4} ?[01]{4}) (?:as|to)(?: exactly)? two hexadecimal digits\.$/,(_,n)=>hex(n))
      .replace(/^A (?:counter|display) stores (?:a number as )?([01]{4}(?: [01]{4}){1,2}) in (?:8421 )?BCD\. What denary number does it show\?$/,(_,n)=>bcd(n))
      .replace(/^A 12-bit register holds ([01]{4} [01]{4} [01]{4}) in two’s complement\. Give its denary value\.$/,(_,n)=>n[0]==='0'?
        'Convert the 12-bit two’s complement integer '+compact(n)+' into denary.':signed(n))
      .replace(/^A 12-bit two’s complement register (?:holds|contains) ([01]{4} [01]{4} [01]{4})\. What is its denary value\?$/,(_,n)=>signed(n))
      .replace(/^An 8-bit two's complement register holds ([01]{8})\. State its signed denary value\.$/,
        'A register contains the following 8-bit two’s complement integer.\n$1\nConvert this integer into denary.')
      .replace(/^A display uses 8421 binary coded decimal \(BCD\)\. Encode denary (\d\d) in 8 bits\.$/,
        'Convert the denary number $1 into 8-bit Binary Coded Decimal (BCD).')
      .replace(/^Write denary (\d+) as an unsigned 8-bit binary number\. Include any leading zeros\.$/,
        'Convert the denary integer $1 into 8-bit unsigned binary.')
      .replace(/^(?:Store|Write) denary (\d+) in (?:a 12-bit unsigned register|unsigned 12-bit binary)\. (?:Write all twelve bits|Keep the leading zeros|Include any leading zeros)\.$/,
        'Convert the denary integer $1 into 12-bit unsigned binary.')
      .replace(/^(?:Represent denary|Write) [−-](\d+) in 8-bit (one|two)['’]s complement\.$/,
        'Give the 8-bit $2’s complement representation of the denary integer −$1.')
      .replace(/^What eight bits represent denary −(\d+) in (one|two)’s complement\?$/,
        'Give the 8-bit $2’s complement representation of the denary integer −$1.');
    // Preserve the bank's operands and units. The app marks
    // only the final value, so never promise a working mark.
    return question
      .replace(/^How many more bytes are in (\d+) KiB than in \1 kB\?$/,
        'Calculate the number of extra bytes in $1 KiB compared with $1 kB.')
      .replace(/^(An 8-bit two's complement adder .+)\. What signed denary value is stored\?$/,
        '$1.\nGive the signed denary value stored.')
      .replace(/^(Capital [A-Z] has ASCII code .+) Write the 7-bit ASCII code for capital ([A-Z])\.$/,
        '$1\nGive the 7-bit ASCII code for the capital letter $2.')
      .replace(/^(Lowercase a has ASCII code .+) Which lowercase letter has denary ASCII code (\d+)\?$/,
        '$1\nIdentify the lower-case letter with denary ASCII code $2.')
      .replace(/^(A UTF-8 label contains .+) How many bytes does it use\?$/,
        '$1\nCalculate the number of bytes required to store the label.')
      .replace(/^Pack (\d+) 7-bit ASCII codes together\. Only the last byte may have unused bits\. How many whole bytes are needed\?$/,
        '$1 character codes are stored using 7-bit ASCII. Only the final byte may contain unused bits.\nCalculate the number of bytes required.')
      .replace(/^(A bitmap uses \d+ colours\.) What is the minimum fixed colour depth\?$/,
        '$1\nState the minimum number of bits per pixel required.')
      .replace(/^(A vector file has a header .+) How many bytes does the file use\?$/,
        '$1\nCalculate the file size in bytes.')
      .replace(/^(An uncompressed icon .+) Find the file size in bytes, assuming no padding\.$/,
        '$1 Assume there is no padding.\nCalculate the file size in bytes.')
      .replace(/^(A file of \d+ bytes contains only a header .+) Find its fixed colour depth, assuming no padding\.$/,
        '$1 Assume there is no padding.\nCalculate the colour depth in bits per pixel.')
      .replace(/^(Each sound sample uses \d+ bits\.) How many amplitude levels are possible\?$/,
        '$1\nCalculate the number of different amplitude levels that can be represented.')
      .replace(/^(A recorder has two channels, .+) How many samples are on the left channel\?$/,
        '$1\nCalculate the number of samples taken on the left channel.')
      .replace(/^(A sound clip lasts .+) How many bytes of uncompressed audio are needed for both channels in total\?$/,
        '$1\nCalculate the total size of the uncompressed audio data for both channels in bytes.')
      .replace(/^(A recording has one channel .+) How long is it in seconds\? (Use 1 kB = 1000 bytes\.)$/,
        '$1 $2\nCalculate the duration of the recording in seconds.')
      .replace(/^Encode the row ([BW]+) using run-length encoding\. (Each run stores .+) How many bytes are needed\?$/,
        'The following row of pixels is compressed using run-length encoding.\n$1\n$2\nCalculate the number of bytes required.')
      .replace(/^(A row has \d+ identical pixels\..+) What is the minimum size in bytes\?$/,
        '$1\nCalculate the minimum size of the encoded row in bytes.')
      .replace(/^(A word of \d+ bytes occurs .+) How many bytes are saved\?$/,
        '$1\nCalculate the number of bytes saved.')
      .replace(/^(Compression reduces a file .+) What percentage of the original size is saved\?$/,
        '$1\nCalculate the percentage reduction in file size.');
  }

  function word(doc,raw,mode){
    const node=doc.createElement('span');
    node.className='bit-word exam-word';
    node.setAttribute('role','img');
    node.setAttribute('aria-label',compact(raw).split('').join(' '));
    if(mode==='cells'){
      node.classList.add('exam-cells');
      for(const digit of raw){
        const cell=doc.createElement('span');
        cell.textContent=digit;
        node.append(cell);
      }
    }else if(mode==='groups'){
      node.classList.add('exam-groups');
      for(const group of raw.match(/.{4}/g)){
        const part=doc.createElement('span');
        part.textContent=group;
        node.append(part);
      }
    }else node.textContent=raw;
    return node;
  }

  // Apply to text nodes of a known question or solution, never a document,
  // an answer draft, an ID, a source-code listing or a student's free text.
  const binaryContext=/\b(?:bits?|binary|BCD|ASCII|byte|register|mantissa|exponent|invert(?:ing)?|flip(?:ping)?|two['’]s|one['’]s|hexadecimal|Unicode)\b/i;
  const pattern=/\b(?:[01]{4}(?: [01]{4}){1,4}|[01]{16}|[01]{12}|[01]{7,8}|[01]\.[01]{3,7}|[01]{4})\b/g;
  function decorate(host,kind=''){
    const source=host.textContent;
    if(!kind&&!binaryContext.test(source)&&!/^\s*(?:[01]{7,8}|[01]{12})\s*$/.test(source)&&!/(?:\b[01]{4} ){1,4}[01]{4}\b/.test(source))return;
    const floating=kind==='float'||/mantissa|exponent/i.test(source);
    const register=/^A register contains the following 8-bit/.test(source);
    for(const node of [...host.childNodes]){
      if(node.nodeType!==3)continue;
      const text=node.data,doc=host.ownerDocument;
      let from=0;
      const fragment=doc.createDocumentFragment();
      for(const match of text.matchAll(pattern)){
        const raw=match[0],i=match.index,before=text.slice(0,i);
        if(raw.includes('.')&&!floating)continue;
        if(raw.length===4&&!/BCD|nibble|four bits|four-bit|complement|hexadecimal| gives | represents /i.test(source)&&kind!=='binary')continue;
        if(/^\s*(?:bytes?|kB|KiB|MB|Hz|pixels?|seconds?|ms)\b/i.test(text.slice(i+raw.length)))continue;
        if(/[\d.]\.$/.test(before)||/^\.\d/.test(text.slice(i+raw.length)))continue;
        // Whitespace in source material remains significant. Add four-bit
        // gaps only in explicit BCD workings or grouped code-point examples.
        const grouped=/^(?:[01]{4}){2,5}$/.test(raw)&&
          (kind==='bcd'||source.includes('gives BCD '+raw)||/\bUnicode\b/i.test(source));
        const bits=word(doc,raw,register?'cells':grouped?'groups':'');
        if(before.endsWith('\n')&&!text.slice(i+raw.length).split('\n')[0].trim())bits.classList.add('exam-operand');
        fragment.append(before.slice(from),bits);
        from=i+raw.length;
      }
      if(from){fragment.append(text.slice(from));node.replaceWith(fragment);}
    }
  }
  function render(host,text,writer){
    const pair=host.tagName==='H2'&&/^A floating-point value has binary mantissa (0\.[01]+) and exponent ([01]+), both in two’s complement\. What is its denary value\?$/.exec(text);
    const printed=pair&&host.parentNode?'Both the mantissa and the exponent use two’s complement. Calculate the denary value of this floating-point number.':stem(text);
    const pixels=printed.match(/^The following row of pixels is compressed.*\n([BW]+)\n/);
    if(pixels)host.classList.add('exam-pixels');
    if(printed!==text)host.classList.add('exam-stem');
    if(writer)writer(host,printed);
    else host.textContent=printed;
    if(pixels){
      const row=[...host.childNodes].find(n=>n.nodeType===3&&n.data.includes(pixels[1]));
      if(row){
        const rest=row.splitText(row.data.indexOf(pixels[1]));
        rest.splitText(pixels[1].length);
        const strip=host.ownerDocument.createElement('span');
        strip.className='exam-row';
        rest.replaceWith(strip);strip.append(rest);
      }
    }
    decorate(host);
    if(pair&&host.parentNode)fields(host.parentNode,[pair.slice(1)]);
  }
  function input(el,width){
    el.classList.add('exam-input');
    el.inputMode='numeric';
    if(width>8)el.parentElement.classList.add('exam-long');
  }
  function answer(el,item){
    if(item.format==='binary'||/^\d+ bits$/.test(item.format))
      decorate(el,/\bBCD\b/.test(item.prompt)?'bcd':'binary');
    return el;
  }
  function fields(host,rows){
    const doc=host.ownerDocument;
    if(rows.some(row=>row[0].includes('.'))&&!/point follows the (?:mantissa )?sign bit/i.test(host.textContent)){
      const info=doc.createElement('p');
      info.className='exam-convention';
      info.textContent='The binary point follows the sign bit of the mantissa.';
      host.append(info);
    }
    const table=doc.createElement('table');
    table.className='exam-fields';
    const header=table.createTHead().insertRow(),body=table.createTBody();
    for(const name of ['Mantissa','Exponent']){
      const th=doc.createElement('th');th.scope='col';th.textContent=name;header.append(th);
    }
    for(const row of rows){
      const tr=body.insertRow();
      for(const value of row)tr.insertCell().append(word(doc,value.replace('.',''),'cells'));
    }
    host.append(table);
  }
  function example(host,text,add){
    const match=/^Mantissa +([01]\.[01]+)\nExponent +([01]+)$/.exec(text);
    if(match)return fields(host,[match.slice(1)]);
    add(host,'pre','recap-round-code',text);
  }
  return Object.freeze({stem,render,decorate,answer,input,fields,example});
})();
