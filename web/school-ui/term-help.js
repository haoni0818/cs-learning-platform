'use strict';
// Keep glosses independent of answer keys, unit conversions and study records.
// The same renderer runs on the school site and in the offline guest file.
((root)=>{
  const terms=new Map([
    ['PCM','Pulse-code modulation. A way to store sound as a sequence of numbers, each representing the signal level at one instant.'],
    ['RLE','Run-length encoding. A compression method for repeated values in a sequence.'],
    ['RGB','Red, green and blue. A colour is described by the intensity of each of these components.'],
    ['ASCII','A character set that assigns a number to each letter, digit and symbol it supports.'],
    ['UTF-8','A way to encode Unicode text as a sequence of bytes.'],
    ['BCD','Binary-coded decimal. A way of writing decimal digits using binary codes.'],
    ['Hz','Hertz. A unit of frequency.'],
    ['kHz','Kilohertz. In audio, this describes how often the recorder takes a sample.'],
    ['ms','Milliseconds. A unit of time used for short durations.'],
    ['KiB','Kibibyte. A unit of storage with a binary prefix.'],
    ['MiB','Mebibyte. A unit of storage with a binary prefix.'],
    ['kB','Kilobyte. A unit of storage with a decimal prefix.'],
    ['MB','Megabyte. A unit of storage with a decimal prefix.'],
    ['LAN','Local area network.'],
    ['WAN','Wide area network.'],
    ['DSL','Digital subscriber line. A type of broadband connection.'],
    ['MAC','Media access control. A MAC address identifies a network interface.'],
    ['CSMA/CD','Carrier sense multiple access with collision detection. A method for sharing an Ethernet link.'],
    ['IP','Internet Protocol. A set of rules for sending packets across networks.'],
    ['IPv4','Internet Protocol version 4. A version of IP with its own address format.'],
    ['IPv6','Internet Protocol version 6. A version of IP with its own address format.'],
    ['DNS','Domain Name System. A naming service used on the Internet.'],
    ['URL','Uniform Resource Locator. The address of a resource.'],
    ['HTTP','Hypertext Transfer Protocol. A set of rules for web requests and responses.'],
    ['HTTPS','HTTP over a secure connection.'],
    ['FTP','File Transfer Protocol. A set of rules for transferring files.'],
    ['WLAN','Wireless local area network.'],
    ['WAP','Wireless access point.'],
    ['WNIC','Wireless network interface card.'],
    ['NIC','Network interface card.'],
    ['NAT','Network address translation. A network device rewrites addresses as traffic passes through it.'],
    ['TTL','Time to live. In DNS this limits how long a stored record may be reused.'],
    ['IMAP','Internet Message Access Protocol. A way for a mail app to access messages on a server.'],
    ['SMTP','Simple Mail Transfer Protocol.'],
    ['TCP/IP','Transmission Control Protocol and Internet Protocol.'],
    ['CPU','Central processing unit.'],
    ['OS','Operating system.'],
    ['RAM','Random access memory.'],
    ['BNF','Backus–Naur form. A notation for grammar rules.'],
    ['TLS','Transport Layer Security.'],
    ['AI','Artificial intelligence.'],
    ['RISC','Reduced instruction set computer.'],
    ['CISC','Complex instruction set computer.'],
    ['SIMD','Single instruction, multiple data.'],
    ['MIMD','Multiple instruction, multiple data.']
  ]);
  const units=new Set(['kHz','Hz','ms','KiB','MiB','kB','MB']);
  const tokens=/CSMA\/CD|TCP\/IP|SMTP|CPU|OS|RAM|BNF|TLS|AI|RISC|CISC|SIMD|MIMD|UTF[-‑]8|WLAN|LANs?|WANs?|IPv[46]|HTTPS?|IMAP|FTP|URL|WAP|WNIC|NIC|NAT|TTL|ASCII|PCM|RLE|RGB|BCD|DSL|MAC|DNS|IP|kHz|Hz|ms|KiB|MiB|kB|MB/g;
  const word=/[\p{L}\p{M}\p{N}_]/u;
  const panels=new WeakMap();
  let serial=0;
  function render(parent,text){
    const source=String(text??'');
    panels.get(parent)?.remove();
    panels.delete(parent);
    parent.textContent=source;
    // Never put a button inside another interactive control, or reveal the
    // expansion when that is the question being asked.
    if(parent.closest('button,a,label,summary,code,pre,[role="button"]')||
       /\b(?:define|expand|meaning of|stands? for|short for|what does .{1,24} mean|full (?:form|name))\b/i.test(source)||
       /\bwhat is (?:an? |the )?[A-Z][A-Za-z0-9/-]*\s*\?/i.test(source))return;
    const doc=parent.ownerDocument,seen=new Set();
    let offset=0,panel,current;
    for(const match of source.matchAll(tokens)){
      const [raw]=match,i=match.index,end=i+raw.length;
      const key=raw.replace('‑','-').replace(/^(LAN|WAN)s$/,'$1');
      const left=source[i-1]||'';
      if(!terms.has(key)||seen.has(key)||word.test(source[end]||'')||
         (word.test(left)&&!(units.has(key)&&/\d/.test(left))))continue;
      seen.add(key);
      if(!panel){
        panel=doc.createElement('div');
        panel.className='term-help-note';
        panel.id='term-help-'+(++serial);
        panel.hidden=true;
        panel.setAttribute('role','status');
        panels.set(parent,panel);
        parent.replaceChildren();
      }
      parent.append(source.slice(offset,i));
      const b=doc.createElement('button');
      b.type='button';
      b.className='term-help-word';
      b.textContent=raw;
      b.title='Explain '+raw;
      b.setAttribute('aria-expanded','false');
      b.setAttribute('aria-controls',panel.id);
      function close(){
        current.setAttribute('aria-expanded','false');
        current.removeAttribute('aria-describedby');
        current=null;
        panel.hidden=true;
        panel.replaceChildren();
      }
      b.onclick=()=>{
        if(current===b){close();return;}
        if(current)close();
        current=b;
        if(panel.parentNode!==parent.parentNode)parent.after(panel);
        panel.hidden=false;
        const title=doc.createElement('strong');
        title.textContent=raw+' · ';
        panel.append(title,terms.get(key));
        b.setAttribute('aria-expanded','true');
        b.setAttribute('aria-describedby',panel.id);
      };
      b.onkeydown=event=>{
        if(event.key==='Escape'&&current){
          event.preventDefault();event.stopPropagation();close();
        }
      };
      parent.append(b);
      offset=end;
    }
    if(panel)parent.append(source.slice(offset));
  }
  root.TermHelp=Object.freeze({render});
})(typeof window==='undefined'?globalThis:window);
