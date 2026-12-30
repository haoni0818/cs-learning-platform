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
      .replace(/^How many bytes does a file of exactly (\d+) KiB contain\?$/, 'Convert $1 KiB into bytes.')
      .replace(/^A file (?:takes up|occupies) (\d+) KiB\. How many bytes (?:does it contain|is that)\?$/,
        'A file has a size of $1 KiB.\nCalculate the size of the file in bytes.')
      .replace(/^Write the binary byte ([01]{4} [01]{4}) as two hexadecimal digits\. The hex digit A means 10\.$/,
        (_,n)=>'The hexadecimal digit A represents denary 10.\n'+hex(n))
      .replace(/^A four-bit two’s complement register holds ([01]{4})\. What signed denary value does it store\?$/,
        'A register contains the following four-bit two’s complement integer.\n$1\nConvert this integer into denary.')
      .replace(/^A (4|four)-bit two’s complement adder adds ([01]{4}) and ([01]{4})\. Does (?:signed )?overflow occur\?( Justify your answer\.)?$/,
        (_,width,a,b,justify)=>'The following '+width+'-bit two’s complement integers are added.\n'+
          a+'\n+ '+b+'\nState whether overflow occurs.'+(justify||''))
      .replace(/^Represent −(\d+) in 8-bit (one|two)’s complement\.$/,
        'Give the 8-bit $2’s complement representation of the denary integer −$1.')
      .replace(/^The row ([BW]+) is compressed using run-length encoding\. (Each run stores .+) Calculate the size in bytes\.$/,
        'The following row of pixels is compressed using run-length encoding.\n$1\n$2\nCalculate the size in bytes.')
      .replace(/^Join ([ABC]+) and ([ABC]+) into one row with no gap\. (Run-length encoding uses .+)\n(.+)$/,
        'The following two sequences are joined with no gap.\n$1   $2\n$3\n$4')
      .replace(/^(?:Write|Convert) the (?:(?:binary|unsigned) )?byte ([01]{4} ?[01]{4}) (?:as|to)(?: exactly)? two hexadecimal digits\.$/,(_,n)=>hex(n))
      .replace(/^Convert the unsigned 12-bit binary number ([01]{4} [01]{4} [01]{4}) to exactly three hexadecimal digits\.$/,
        (_,n)=>'Convert the unsigned 12-bit binary integer into hexadecimal. Give three digits.\n'+compact(n))
      .replace(/^A (?:counter|display) stores (?:a number as )?([01]{4}(?: [01]{4}){1,2}) in (?:8421 )?BCD\. What denary number does it show\?$/,(_,n)=>bcd(n))
      .replace(/^A 12-bit register holds ([01]{4} [01]{4} [01]{4}) in two’s complement\. Give its denary value\.$/,(_,n)=>n[0]==='0'?
        'Convert the 12-bit two’s complement integer '+compact(n)+' into denary.':signed(n))
      .replace(/^A 12-bit two’s complement register (?:holds|contains) ([01]{4} [01]{4} [01]{4})\. What is its denary value\?$/,(_,n)=>signed(n))
      .replace(/^An 8-bit two's complement register holds ([01]{8})\. State its signed denary value\.$/,
        'A register contains the following 8-bit two’s complement integer.\n$1\nConvert this integer into denary.')
      .replace(/^A display uses 8421 binary coded decimal \(BCD\)\. Encode denary (\d\d) in 8 bits\.$/,
        'Convert the denary number $1 into 8-bit Binary Coded Decimal (BCD).')
      .replace(/^A display uses 8421 binary coded decimal \(BCD\)\. Encode denary (\d{3}) in 12 bits\.$/,
        'Convert the denary number $1 into 12-bit Binary Coded Decimal (BCD).')
      .replace(/^Write denary (\d+) as an unsigned 8-bit binary number\. Include any leading zeros\.$/,
        'Convert the denary integer $1 into 8-bit unsigned binary.')
      .replace(/^(?:Store|Write) denary (\d+) in (?:a 12-bit unsigned register|unsigned 12-bit binary)\. (?:Write all twelve bits|Keep the leading zeros|Include any leading zeros)\.$/,
        'Convert the denary integer $1 into 12-bit unsigned binary.')
      .replace(/^(?:Represent denary|Write) [−-](\d+) in (8|12)-bit (one|two)['’]s complement\.$/,
        'Give the $2-bit $3’s complement representation of the denary integer −$1.')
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
    if(mode==='cells'||mode==='groups')raw=compact(raw);
    if(compact(raw).length>=16)node.classList.add('exam-wide');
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
    const register=/^A register contains the following (?:8|four)-bit/.test(source);
    // An IPv6 address, denary quantity, instruction literal or code listing is never a bit field.
    if(/^(?:PRE|CODE|INPUT|TEXTAREA)$/.test(host.tagName))return;
    for(const node of [...host.childNodes]){
      if(node.nodeType!==3)continue;
      const text=node.data,doc=host.ownerDocument;
      let from=0;
      const fragment=doc.createDocumentFragment();
      for(const match of text.matchAll(pattern)){
        const raw=match[0],i=match.index,before=text.slice(0,i);
        const after=text.slice(i+raw.length);
        if(/:[a-f\d]*$/i.test(before)&&/^[a-f\d]*:/i.test(after)||/(?:[a-f\d]{1,4}:){2,}$/i.test(before))continue;
        if(raw.includes('.')&&!floating)continue;
        if(raw.length===4&&!/BCD|nibble|four bits|four-bit|complement|hexadecimal| gives | represents /i.test(source)&&!['binary','register','memory','bcd'].includes(kind))continue;
        if(/^\s*(?:bytes?|[kmgt]i?B|[kmg]?Hz|pixels?|seconds?|ms|colours|samples|bits? per second)\b/i.test(after))continue;
        if(/(?:denary|base 10|[=×÷])\s*$/i.test(before)&&raw.length===4&&!floating&&kind!=='binary')continue;
        if(/[\d.]\.$/.test(before)||/^\.\d/.test(text.slice(i+raw.length)))continue;
        // Preserve printed groups. Only add new gaps in explicit working,
        // memory data columns and the referenced Unicode examples.
        const grouped=/^(?:[01]{4}){2,5}$/.test(compact(raw))&&
          (kind==='bcd'||kind==='memory'||raw.includes(' ')||source.includes('gives BCD '+raw)||/\bUnicode\b/i.test(source));
        const bits=word(doc,raw,register||kind==='register'?'cells':grouped?'groups':'');
        if(before.endsWith('\n')&&!text.slice(i+raw.length).split('\n')[0].trim())bits.classList.add('exam-operand');
        fragment.append(before.slice(from),bits);
        from=i+raw.length;
      }
      if(from){fragment.append(text.slice(from));node.replaceWith(fragment);}
    }
  }
  function render(host,text,writer){
    const pair=/^A floating-point value has binary mantissa (0\.[01]+) and exponent ([01]+), both in two’s complement\. What is its denary value\?$/.exec(text)||
      /^A floating-point number has mantissa (0\.[01]+) in binary and exponent ([01]+) in three-bit two’s complement\. What is its denary value\?$/.exec(text);
    const full=pair&&host.parentNode&&!['SPAN','BUTTON','STRONG'].includes(host.tagName);
    const printed=full?'Both the mantissa and the exponent use two’s complement. Calculate the denary value of this floating-point number.':stem(text);
    const pixels=printed.match(/^The following (?:row of pixels|two sequences).*\n([BW]+|[ABC]+   [ABC]+)\n/);
    const sum=printed.match(/\n([01]{4,16})\n\+ ([01]{4,16})\n/);
    host.classList.toggle('exam-stem',printed!==text||/^(?:A register contains the following |Convert the following unsigned binary integer)/.test(printed));
    if(host.matches('h1,h2,.hw-prompt,.repair-prompt,.recap-prompt,.studio-preview,.remix-copy,.recall-prompt,.lab-question'))host.classList.add('exam-task');
    if(writer)writer(host,printed);
    else host.textContent=printed;
    if(sum){
      // Use the given operands only. A denary addition must not reveal the conversion.
      const row=[...host.childNodes].find(n=>n.nodeType===3&&n.data.includes(sum[0]));
      if(row){
        const data=row.splitText(row.data.indexOf(sum[0]));
        data.splitText(sum[0].length);
        const doc=host.ownerDocument,stack=doc.createElement('span');
        stack.className='exam-addition';
        const sign=doc.createElement('span');
        sign.textContent='+';
        stack.append(word(doc,sum[1]),sign,word(doc,sum[2]));
        data.replaceWith(stack);
      }
    }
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
    if(full)fields(host.parentNode,[pair.slice(1)]);
  }
  // Render existing labels in previews without reading or rewriting saved work.
  function preview(host){
    render(host,host.textContent);
    return host;
  }
  function option(host,prompt){
    decorate(host,/mantissa|exponent/i.test(prompt)?'float':/^[01]{4,}(?: [01]{4})*$/.test(host.textContent)?'binary':'');
    return host;
  }
  // These lines are scratch space, with no name or storage handler. Only the
  // original final-answer control goes through the checker.
  function working(form,item){
    if(item.format!=='denary'||!/\bCalculate\b/.test(stem(item.prompt)))return;
    const doc=form.ownerDocument,label=doc.createElement('label');
    label.className='exam-working';
    label.append('Working');
    const note=doc.createElement('span');
    note.textContent='Optional · not saved';
    const space=doc.createElement('textarea');
    space.rows=2;space.autocomplete='off';space.spellcheck=false;
    space.maxLength=1200;
    label.append(note,space);form.before(label);
  }
  // Teacher-authored questions retain their exact text and line breaks. Keep
  // code separate so literals, indentation and line numbers cannot be regrouped.
  function written(host){
    const text=host.textContent;
    const listing=/(?:^|\n)(?=(?:DECLARE |FOR |WHILE |REPEAT\b|PROCEDURE |FUNCTION |class \w+[:(]|def \w+\(|\w+ ← ))/.exec(text);
    if(!listing){decorate(host);return;}
    const start=listing.index+listing[0].length;
    const tail=text.slice(start).search(/\n(?=(?:State|Give|Calculate|Show|Write|Identify|Explain|Describe|What) )/);
    const end=tail<0?text.length:start+tail;
    const code=host.ownerDocument.createElement('code');
    code.className='exam-listing';
    code.textContent=text.slice(start,end);
    host.replaceChildren(text.slice(0,start),code,text.slice(end));
    decorate(host);
  }
  function input(el,width){
    el.classList.add('exam-input');
    el.inputMode='numeric';
    if(width>8)el.parentElement.classList.add('exam-long');
    if(width===12)el.parentElement.classList.add('exam-twelve');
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
  // Convert only recognised formats with a full, rectangular set of rows.
  // The paper may label the vertical axis A or C. Keep its actual order.
  function dataTable(host,text){
    const lines=text.split('\n'),start=/^Head = \d+$/.test(lines[0])?1:0;
    const name=lines[start]||'';
    const map=/^[AC] +00 +01 +11 +10$/.test(name);
    if(!map&&!/^(?:Index  +(?:Data|Team|1)|Job  +Arrival|Page  +Frame|Node  +(?:g|Previous))/.test(name))return false;
    const note=lines.at(-1)==='– means empty';
    const rows=lines.slice(start,note?-1:undefined).map(row=>row.trim().split(/ {2,}/));
    if(rows.length<2||rows.some(row=>row.length!==rows[0].length))return false;
    const doc=host.ownerDocument,table=doc.createElement('table');
    table.className='exam-data'+(map?' exam-map':'');
    if(start)table.createCaption().textContent=lines[0];
    const head=table.createTHead(),body=table.createTBody();
    rows.forEach((row,r)=>{
      const tr=(r?body:head).insertRow();
      row.forEach((value,i)=>{
        const cell=doc.createElement(!r||!i?'th':'td');
        if(!r||!i)cell.scope=r?'row':'col';
        if(map&&!r&&!i){
          const pair=value==='A'?'BC':'AB';
          cell.setAttribute('aria-label','Rows '+value+', columns '+pair);
          for(const label of [value,pair]){
            const span=doc.createElement('span');span.textContent=label;cell.append(span);
          }
        }else cell.textContent=value;
        tr.append(cell);
      });
    });
    host.append(table);
    if(note)host.append(lines.at(-1));
    return true;
  }
  function example(host,text,add,cls='recap-round-code'){
    if(dataTable(host,text))return;
    const match=/^Mantissa +([01]\.[01]+)\nExponent +([01]+)$/.exec(text);
    if(match)return fields(host,[match.slice(1)]);
    const code=add(host,'pre',cls,text);
    if(/^Before +[01]\.[01]+/.test(text))code.classList.add('exam-normalise');
  }
  return Object.freeze({stem,render,preview,option,written,decorate,answer,input,fields,example,working});
})();
