'use strict';

// Chapters share the old four-slot skill numbering. Each network topic
// leaves its fourth position unused. Card IDs use a separate base of ten.
window.GuestNetworks=((topics)=>{
  const titles=['Information representation','Communication','G12 review'];
  const sketches=[
    'M12 4h8v7h-8zM4 21h8v7H4zM20 21h8v7h-8zM16 11v5M8 21v-5h16v5',
    'M4 5h24v8H4zM4 19h24v8H4zM8 9h1M8 23h1M20 9h4M20 23h4',
    'M12 12h8v8h-8zM4 4h5v5H4zM23 4h5v5h-5zM4 23h5v5H4zM23 23h5v5h-5zM9 9l3 3M23 9l-3 3M23 23l-3-3M9 23l3-3',
    'M5 15h22v11H5zM9 15V7M23 15V7M10 21h1M15 21h1M20 21h2',
    'M4 12q12-11 24 0M8 17q8-8 16 0M12 22q4-4 8 0M15 26h2',
    'M3 10h8l-3-3M11 10l-3 3M29 22h-8l3-3M21 22l3 3M18 5l-6 12h8l-6 10',
    'M4 6h24v20H4zM4 12h24M8 9h1M13 9h1M8 19h3M15 19h3M22 19h2',
    'M9 25a6 6 0 1 1 0-12 8 8 0 0 1 15 2 5 5 0 0 1 0 10z',
    'M16 3a13 13 0 1 0 0 26 13 13 0 1 0 0-26M16 3q-12 13 0 26M16 3q12 13 0 26M4 16h24',
    'M5 6h22v20H5zM5 13h22M5 19h22M13 13v13',
    'M4 10h23l-5-5M28 22H5l5 5M5 15v2M13 15v2M21 15v2',
    'M7 7h18v18H7zM12 12h8v8h-8zM12 3v4M20 3v4M3 12h4M3 20h4M25 12h4M25 20h4M12 25v4M20 25v4',
    'M4 5h24v20H4zM4 11h24M9 16l3 3-3 3M16 22h6',
    'M6 13h20v14H6zM10 13V9a6 6 0 0 1 12 0v4M16 19v3',
    'M4 5h6v6H4zM4 21h6v6H4zM22 13h6v6h-6zM10 8l12 8-12 8',
    'M16 3 4 9v14l12 6 12-6V9zM4 9l12 6 12-6M16 15v14M10 6l12 6',
    'M11 4h10v7H11zM16 11v5M7 21v-5h18v5M3 21h8v7H3zM21 21h8v7h-8z',
    'M5 4h22v24H5zM10 10h4M18 10h4M10 16h4M18 16h4M10 22h4M18 22h4'
  ];
  // Link cards to skills only when they practise the same distinction.
  const transfer=[
    [0,0,0,0],[1,0,2,2],[0,1,2,1],[0,1,2,0],[0,0,2,2],
    [0,1,2,1],[0,1,2,2],[0,1,1,2],[0,1,1,1],
    ...topics.slice(9,15).map(()=>[0,1,2,0]),
    [0,1,2,0], [0,1,2,1], [0,1,2,0] // Python, declarative, assembly
  ].slice(0,topics.length);
  const links=new Map();
  transfer.forEach((row,i)=>row.forEach((skill,j)=>links.set(60+10*i+j,24+4*i+skill)));
  const skills=topics.flatMap((t,i)=>t.skills.map((_,j)=>24+4*i+j));
  const inChapter=(state,i)=>state.chapter===3?i>=15&&i<6+topics.length:state.chapter===2?i>=6&&i<15:i<6;

  function cycle(state,day,extra){
    const pool=skills.filter(id=>inChapter(state,Math.floor(id/4)));
    const tries=id=>state.tries?.[id]||0;
    const shuffled=ids=>ids.map((_,i)=>ids[(day*5+i*7)%ids.length]);
    if(state.chapter!==3)return extra?shuffled(pool):pool.sort((a,b)=>tries(a)-tries(b)||a-b);
    // Rank the two strands independently so earlier Paper 3 attempts never
    // crowd out programming (or vice versa). Scheduled reviews take priority
    // over this rotation in the host's daily planner.
    function rank(ids,first,units){
      if(extra)return shuffled(ids);
      const order=id=>(id%4)*units+((Math.floor(id/4)-first+day)%units);
      return ids.sort((a,b)=>tries(a)-tries(b)||order(a)-order(b));
    }
    const paper=rank(pool.filter(id=>id<84),15,6);
    const code=rank(pool.filter(id=>id>=84),21,3);
    if(!code.length)return paper;
    return code.flatMap((id,i)=>[paper[2*i],id,paper[2*i+1]]);
  }
  function heading(host,state,{add,button,count,choose,lineIcon}){
    const current=state.chapter||1;
    const line=add(host,'div','course-line');
    add(line,'span','eyebrow','9618 Computer Science');
    const label=current===3?'G12':'Chapter '+current;
    const change=button(line,'chapter-select',label,open);
    change.setAttribute('aria-haspopup','dialog');
    change.setAttribute('aria-label','Choose course, currently '+label);
    add(host,'h1','',titles[current-1]);
    function open(){
      const dlg=add(document.body,'dialog','chapter-dialog');
      const top=add(dlg,'div','chapter-header');
      const title=add(top,'h2','','Choose course');
      title.id='chapter-heading';
      dlg.setAttribute('aria-labelledby',title.id);
      button(top,'exit','Cancel',()=>dlg.close());
      const completed=[0,0,0];
      for(let i=0;i<topics.length+6;i++)completed[i>=15?2:i>=6?1:0]+=count('passed',i);
      titles.forEach((name,index)=>{
        const n=index+1;
        const b=button(dlg,'chapter-row','',()=>{
          dlg.close();
          if(current!==n)choose(n);
        });
        b.dataset.chapter=n;
        const copy=add(b,'span','');
        add(copy,'small','',n===3?'G12 · A Level':'G11 · Chapter '+n);
        add(copy,'strong','',n===3?'Paper 3 & programming':name);
        add(copy,'span','chapter-score',completed[index]+' / '+[24,27,skills.length-27][index]+' skills passed');
        if(n===current){
          b.setAttribute('aria-current','true');b.autofocus=true;
          lineIcon(add(b,'span','chapter-tick'),'check');
        }
      });
      add(dlg,'p','','Daily goals are shared. You can finish a round you’ve already started.');
      dlg.onclose=()=>dlg.remove();
      dlg.showModal();
    }
  }
  function choices(form,item,add){
    form.classList.add('network-form');
    const set=add(form,'fieldset','network-options');
    add(set,'legend','network-legend','Tick (✓) one box.');
    item.options.forEach((text,i)=>{
      const label=add(set,'label','network-choice');
      const input=add(label,'input');
      input.type='radio';input.name='network';input.value=String(i);
      const tag=add(label,'span','network-letter exam-tick');
      tag.setAttribute('aria-hidden','true');
      const option=add(label,'span','network-text',text);
      window.ExamLayout?.option(option,item.prompt);
    });
    return set;
  }
  function read(form,item){
    const selected=form.querySelector('input[name="network"]:checked');
    if(!selected||!item.options[selected.value])throw Error('Choose one answer.');
    return item.options[selected.value];
  }
  function explain(host,item,answer,right,used,{add,button,terms}){
    host.classList.add('network-feedback');
    if(right)add(host,'strong','',used?'Correct with a hint':'Correct');
    else{
      if(item.check)host.classList.add('repair-feedback');
      if(answer!==undefined){
        add(host,'small','network-picked','Your answer');
        const picked=add(host,'p','network-miss',answer);
        window.ExamLayout?.option(picked,item.prompt);
        const reason=item.tips?.[item.options.indexOf(answer)];
        if(reason)terms(add(host,'p','network-tip'),reason);
      }
      add(host,'small','network-key','Correct answer');
      const correct=add(host,'strong','network-answer',item.answer);
      window.ExamLayout?.option(correct,item.prompt);
    }
    terms(add(host,'p','network-why'),item.explanation);
    if(!right&&item.check)window.RepairCoach.step(host,item.check,{add,button,terms});
  }
  return Object.freeze({topics,sketches,links,skills,inChapter,cycle,heading,choices,read,explain});
})([{"name":"LANs and WANs","skills":[{"name":"Network reach","items":[{"prompt":"One arena runs its own Wi-Fi for 2,000 ticket scanners. Why can this still be a LAN?","format":"choice","options":["Each scanner has a wireless network card.","The scanners share a network within one site.","The scanners all use the same application."],"key":1,"answer":"The scanners share a network within one site.","unit":"","hint":"Imagine replacing every scanner with a desk PC. What stays the same?","explanation":"The network covers one arena under one operator. A wireless LAN can serve many devices. The application and the choice of radio do not determine its reach.","tips":["A wireless card tells you how a scanner connects. It gives no information about the size of the network.",null,"Scanners in different countries could use the same app. Look at where the scanners connect."],"check":{"prompt":"A museum runs one network inside its building. It adds 500 tablets to that network. How would you classify it now?","options":["A WAN","A LAN"],"key":1,"why":"The network still covers one building, even with hundreds of extra devices."}},{"prompt":"A cinema chain links the LANs of two cinemas 500 km apart. Both belong to one company. How should the link be described?","format":"choice","options":["A LAN link because both ends have the same owner","A LAN link because only two sites are connected","A WAN link joining geographically distant sites"],"key":2,"answer":"A WAN link joining geographically distant sites","unit":"","hint":"Look at the distance between the sites, then consider what the link joins.","explanation":"Each cinema can run its own LAN. The connection across the region joins those LANs into a WAN, even when one company owns them both.","tips":["One company can operate networks across several countries. Ownership alone tells you little about distance.","Even two sites can be far apart. The 500 km between these cinemas is the key clue.",null],"check":{"prompt":"Two tiny branches of the same bank are 900 km apart. Which kind of network could link their LANs?","options":["A WAN","A single LAN"],"key":0,"why":"The two branches are far apart even though they have the same owner and very few staff."}},{"prompt":"The school has a LAN in each of two cities. Which file transfer needs a WAN?","format":"choice","options":["From a lab PC to the printer beside it on the same LAN","Between two library PCs on the same LAN","From one campus to the other"],"key":2,"answer":"From one campus to the other","unit":"","hint":"Trace where each journey starts and ends.","explanation":"The two campuses have separate local networks. A link across cities joins them over a wide area.","tips":["The PC can reach the printer on its own LAN without sending the file beyond the lab.","Both library PCs are on the same LAN, so the transfer can stay within it.",null],"check":{"prompt":"A shop PC sends one delivery note to a printer on its LAN and another to a warehouse 300 km away. Which note travels over a WAN?","options":["The one sent to the warehouse printer","The one sent to the local printer"],"key":0,"why":"The warehouse print job must cross the gap between sites, while the local job can stay on the shop network."}},{"prompt":"A pupil on the school LAN opens a website hosted overseas. How does this affect the network inside the school?","format":"choice","options":["It remains a LAN.","It becomes part of the website’s local network.","It becomes a WAN until the browser closes."],"key":0,"answer":"It remains a LAN.","unit":"","hint":"Has anything changed about the area covered by the school’s own equipment?","explanation":"The school LAN covers the same site. Accessing a distant server uses other networks beyond it.","tips":[null,"Opening a page lets two separate networks exchange data. It does not merge them.","The browser changes where the pupil sends requests. The school network still covers the same site."],"check":{"prompt":"A café connects its LAN to the Internet to place orders abroad. Which part of this setup spans countries?","options":["The LAN in the café","The route to the supplier"],"key":1,"why":"The route continues beyond the café through other networks to reach the supplier."}}]},{"name":"Shared resources","items":[{"prompt":"A school loses its only Internet connection. Its LAN still works. Which task can a PC finish using just that LAN?","format":"choice","options":["Send a saved file to a pupil working from home","Upload a saved file to a public cloud drive","Print a saved file on the lab’s network printer"],"key":2,"answer":"Print a saved file on the lab’s network printer","unit":"","hint":"Trace the path to each destination. Which path stays inside the school?","explanation":"The print job travels from the PC to the printer over the working LAN. The cloud drive and the pupil at home both require a working external link.","tips":["The pupil at home is outside the school LAN. Sending the file there needs the connection that failed.","The public drive stores files off site. Saving a file on the PC first will not restore the missing link.",null],"check":{"prompt":"A shop’s Internet service stops. Its LAN still works. Which price list can a till open over the network?","options":["One on the supplier’s public website","One on the shop’s LAN server"],"key":1,"why":"The till can reach the LAN server without using the failed Internet connection."}},{"prompt":"Three desks edit the same seating plan. Separate copies often disagree. Which use of their LAN tackles this problem directly?","format":"choice","options":["Send each desk a separate attachment after lunch","Open one shared plan on the local file server","Copy the plan to each desk at the start of the day"],"key":1,"answer":"Open one shared plan on the local file server","unit":"","hint":"What happens to the next edit a minute after the copies are distributed?","explanation":"A shared file gives each desk the same current version when it opens the plan. Independent copies can diverge as soon as one desk saves an edit.","tips":["An attachment takes a snapshot. A change made after lunch will be missing from the other attachments.",null,"The morning copies match only until someone edits one. The change stays on that desk’s copy."],"check":{"prompt":"An organiser updates a timetable several times a day. Which link should staff use to see the latest saved changes?","options":["A link to the shared timetable being edited","A link to a copy saved that morning"],"key":0,"why":"Opening the shared file retrieves the saved edits made since the morning copy was created."}},{"prompt":"Six art PCs share one network printer. Two pupils send posters while it is busy. What can a shared print queue do?","format":"choice","options":["Hold the jobs until the printer is free","Give each PC a separate physical printer","Make the printer produce two posters at once"],"key":0,"answer":"Hold the jobs until the printer is free","unit":"","hint":"Think about what can be stored while the hardware is busy.","explanation":"The queue holds waiting jobs and sends them to the same printer in turn. Sharing does not add printing hardware.","tips":[null,"The queue stores print jobs in software. It cannot add a physical printer to a desk.","The queue can accept several jobs at once, but the printer still handles them in turn."],"check":{"prompt":"A label printer is busy. A second label joins its queue. What happens when the first job finishes and the printer is ready?","options":["The waiting label prints automatically","The second user has to send the label again"],"key":0,"why":"The queue kept the second job so it can send it to the printer as soon as the printer is free."}},{"prompt":"A club stores its magazine in a shared folder on the school LAN. Members should read it but only editors may change it. What helps?","format":"choice","options":["Give every member write access to the folder","Set different folder permissions for each group","Let only editors connect to the school LAN"],"key":1,"answer":"Set different folder permissions for each group","unit":"","hint":"Both groups need to open the same files.","explanation":"Read access lets members open the magazine. Editors also need write access to save changes.","tips":["Write access would let ordinary members change the magazine too. They only need to open it.",null,"Blocking the LAN would also stop ordinary members from opening the magazine to read it."],"check":{"prompt":"A theatre shares a script. Actors should be able to open it but only the director may save edits. Which access should actors have?","options":["Read and write","Read only"],"key":1,"why":"Read access lets actors open the script while keeping saved changes under the director’s control."}}]},{"name":"Internet access","items":[{"prompt":"A coach sends its position throughout a journey. There is mobile coverage along the route and Wi-Fi only at stops. Which connection fits?","format":"choice","options":["A cellular modem with a mobile data plan","A Wi-Fi adapter using access points at stops","A dedicated cable between the two terminals"],"key":0,"answer":"A cellular modem with a mobile data plan","unit":"","hint":"The coach must send updates while moving between stops.","explanation":"A cellular modem uses nearby base stations as the coach moves. The access points only cover stops, and a fixed line joins fixed locations.","tips":[null,"Access points at stops leave gaps between them. The coach needs to send updates while it moves.","A fixed cable connects the two terminals. The moving coach has no connection to that cable on the road."],"check":{"prompt":"A delivery van needs live traffic updates. Mobile data covers the route, while Wi-Fi works only at the depot. Which link can serve the whole trip?","options":["Mobile data","Depot Wi-Fi"],"key":0,"why":"Mobile coverage continues along the road after the van leaves the depot’s Wi-Fi range."}},{"prompt":"A cabin has a copper telephone line with a DSL service. Which part of the home gateway converts data to and from signals suitable for that line?","format":"choice","options":["The wireless access point","The Ethernet switch","The built-in DSL modem"],"key":2,"answer":"The built-in DSL modem","unit":"","hint":"Separate the link to the provider from the connections inside the cabin.","explanation":"The modem modulates and demodulates signals on the telephone line. The switch handles local Ethernet frames and the access point connects wireless devices.","tips":["The access point handles radio signals between nearby devices and the gateway. The question concerns the telephone line.","The switch forwards frames between local Ethernet ports. It cannot convert them into telephone line signals.",null],"check":{"prompt":"A home gateway connects to a telephone line and provides Wi-Fi. Which part handles the Wi-Fi radio link to a speaker?","options":["The telephone line modem","The wireless access point"],"key":1,"why":"The access point exchanges radio signals with nearby devices while the modem handles the external line."}},{"prompt":"A school has working Wi-Fi and a router. It has no connection beyond its site. What must it arrange to reach public websites?","format":"choice","options":["A faster switch between the classrooms","A second wireless access point in the hall","An Internet connection from a service provider"],"key":2,"answer":"An Internet connection from a service provider","unit":"","hint":"Which change would carry traffic off the school site?","explanation":"An Internet service provider connects the school to the Internet. Extra local equipment alone cannot supply that service.","tips":["A faster switch can move data between classrooms more quickly. It still leaves the school with no external link.","Another access point gives more rooms Wi-Fi coverage. It still connects them to the same isolated network.",null],"check":{"prompt":"A studio has working Wi-Fi but no external link. Its website is hosted overseas. What would let the studio update the live site?","options":["Arrange Internet service","Extend Wi-Fi into the next room"],"key":0,"why":"An Internet service gives the studio a route to the overseas host."}},{"prompt":"On a field trip a phone shares its mobile data with a tablet over Wi-Fi. The phone loses mobile coverage. Why do new web pages stop loading?","format":"choice","options":["The tablet must now be outside Wi-Fi range.","The phone has lost its route to the Internet.","The tablet needs its own SIM to use the phone."],"key":1,"answer":"The phone has lost its route to the Internet.","unit":"","hint":"Trace the two links from the tablet to the web.","explanation":"The tablet can still reach the phone over Wi-Fi. The phone needs mobile coverage for the next part of the journey.","tips":["Mobile coverage describes the phone’s link to the provider. The tablet can still be close enough for Wi-Fi.",null,"The phone supplies the mobile connection for both devices. The tablet was already using it over Wi-Fi."],"check":{"prompt":"A laptop connects by Wi-Fi to a phone with working mobile data. The laptop moves out of Wi-Fi range. Which link has failed?","options":["Phone to mobile provider","Laptop to phone"],"key":1,"why":"The phone still has mobile data, but the laptop can no longer reach the phone by radio."}}]}],"cards":[{"front":"Which two features typically distinguish a LAN from a WAN?","back":"A LAN covers a small area and one organisation usually manages the equipment. A WAN spans larger areas and often uses leased links to connect LANs."},{"front":"A shop links tills to its printer and sends totals to a branch in another city. Classify the two networks.","back":"The tills and printer share a LAN. The link between branches is part of a WAN because it connects networks in different cities."},{"front":"Three office LANs use two WAN links, A–B and B–C. If B–C fails, can C still use its own local printer and send files to A?","back":"C can still print locally. It cannot send files to A because the failed link breaks its only route, C → B → A."},{"front":"A single building has 600 wireless devices. Does the number of devices or the use of Wi-Fi make this a WAN?","back":"No. A network in one building under one organisation can be a wireless LAN (WLAN). Wi-Fi uses radio waves. Device count alone tells you little about coverage."}]},{"name":"Clients and servers","skills":[{"name":"Client and server roles","items":[{"prompt":"A kiosk asks a ticket server for the seats still available. The server sends a list. Which device acts as the client in this exchange?","format":"choice","options":["The ticket server, because it sends the list","The kiosk, because it requests a service","The switch, because it carries the request"],"key":1,"answer":"The kiosk, because it requests a service","unit":"","hint":"Sending data is part of both roles. Who asked for the service?","explanation":"The kiosk requests the seat list, so it is the client. The ticket server provides the requested service. The switch just forwards frames.","tips":["Sending the seat list is how the ticket server fulfils a request. Look for the device that asked for the list.",null,"The switch carries someone else’s request. It never asks for seat information itself."],"check":{"prompt":"A watch asks a weather service for tomorrow’s forecast. The service replies with a chart. Which device acts as the client?","options":["The weather server","The watch"],"key":1,"why":"The watch starts the exchange by asking the service for a forecast."}},{"prompt":"A web server receives an order from a phone. It then asks a database server to check stock. What is the web server’s role in the stock check?","format":"choice","options":["A client requesting stock information","A router forwarding a stock request","A server supplying stock information"],"key":0,"answer":"A client requesting stock information","unit":"","hint":"Consider only the second exchange. Which machine asks for stock information?","explanation":"The web server makes a new request to the database, so it acts as a client in that exchange. It still provides the web service to the phone.","tips":[null,"The web server creates a new stock query. A router would forward packets towards their destination.","The web server serves the phone, but the database supplies the stock information in the second exchange."],"check":{"prompt":"A booking site receives a reservation, then asks a payment service to charge a card. What role does the site play in the payment request?","options":["Client","Server"],"key":0,"why":"The site requests a charge from the payment service, so it acts as a client for that step."}},{"prompt":"A pupil uploads a video from a laptop to the school file server. The laptop asks the server to store it. Which is the client?","format":"choice","options":["The switch carrying the upload","The laptop","The file server"],"key":1,"answer":"The laptop","unit":"","hint":"Who requests the service, even when most data travels away from them?","explanation":"The laptop requests storage, so it is the client. Sending the video does not make it the server.","tips":["Carrying the upload only moves data between devices. The switch never asks for file storage.",null,"The file server accepts the request and provides storage. Look for the device asking to save the video."],"check":{"prompt":"A phone asks a backup service to store 50 photos. Nearly all the data travels from the phone to the service. Which is the client?","options":["The phone","The backup server"],"key":0,"why":"The phone requests storage even though it sends most of the data."}},{"prompt":"A library PC runs a print service for the class. Other PCs ask it to queue worksheets. What role does the library PC play for these requests?","format":"choice","options":["Print client","Network switch","Print server"],"key":2,"answer":"Print server","unit":"","hint":"Identify the device that manages the jobs for others.","explanation":"The library PC provides a service to the requesting PCs. An ordinary PC can run server software.","tips":["A print client asks for a job to be queued. The library PC handles those requests for other PCs.","A switch forwards frames between devices. Managing a list of print jobs is an application service.",null],"check":{"prompt":"A player’s laptop runs a game that accepts requests from other players to join. What role does it have when handling those requests?","options":["Game client","Game server"],"key":1,"why":"The laptop provides a service to joining players even though it is an ordinary personal computer."}}]},{"name":"Peer-to-peer sharing","items":[{"prompt":"Two musicians share recordings directly between their laptops. Either can request or supply a track. What makes this peer-to-peer?","format":"choice","options":["Each laptop connects to the same wireless access point.","Each laptop can serve files as well as request them.","Each laptop has the same recording software installed."],"key":1,"answer":"Each laptop can serve files as well as request them.","unit":"","hint":"Think about where the recordings come from when a musician requests one.","explanation":"Both laptops can provide and request recordings without a dedicated file server. Sharing an access point or an application does not determine those roles.","tips":["The same access point could connect both laptops to a central server. Check which devices actually supply tracks.",null,"Identical software can also fetch all recordings from a central server. What matters is who can supply them."],"check":{"prompt":"A group uses the same drawing app. Which setup shows peer-to-peer sharing?","options":["Each tablet can fetch and supply drawings directly","All tablets fetch drawings from one dedicated server"],"key":0,"why":"Each tablet can provide a drawing to another tablet as well as request one."}},{"prompt":"Each editor shares files on a peer-to-peer network. The PC holding the only copy of a poster goes offline. What changes for the other PCs?","format":"choice","options":["They can retrieve the poster from any remaining peer.","They lose access to the poster but can still share their own files.","They lose access to all shared files across the network."],"key":1,"answer":"They lose access to the poster but can still share their own files.","unit":"","hint":"Which computer actually holds the requested file?","explanation":"The poster is unavailable because its host is offline. Other peers can still provide their files. Peer-to-peer sharing does not automatically replicate every file.","tips":["The other peers know how to request a file, but none of them has a copy of this poster to send.",null,"The offline PC holds the poster. Files on the other PCs can still be requested directly from their owners."],"check":{"prompt":"PCs X and Y share files as peers. X alone stores a film and Y alone stores a map. X shuts down. What can a third peer still fetch?","options":["Both the map and the film","The map only"],"key":1,"why":"Y can still send its map, but the only copy of the film is on X."}},{"prompt":"Three laptops share recordings directly as peers. A and B each hold a full copy of a song. A shuts down. How can C still get the song?","format":"choice","options":["Wait for A because it shared the song first","Ask the switch for its saved copy","Request the copy shared by B"],"key":2,"answer":"Request the copy shared by B","unit":"","hint":"Which device still holds the entire file and can serve it?","explanation":"B can supply its own copy directly to C. A peer that shared a file first need not stay online once others have copies.","tips":["B already has the whole song. It can serve that copy even if A supplied it originally.","A switch forwards data as it travels across the network. It does not keep a song library for later requests.",null],"check":{"prompt":"Peers J and K both share a photo. J disconnects. Which device can supply the photo to a new peer now?","options":["The network switch","Peer K"],"key":1,"why":"K has a complete copy and can send it directly to the new peer."}},{"prompt":"Each drama club PC shares its own folder directly with the others. There is no central account system. Where must access for a new member be set?","format":"choice","options":["On each PC sharing a folder with the member","Only on the new member’s PC","Only on the switch connecting the PCs"],"key":0,"answer":"On each PC sharing a folder with the member","unit":"","hint":"Which machines control the folders being opened?","explanation":"Each peer controls access to its own files. A change on one PC does not update the permissions on the others.","tips":[null,"Changing the new member’s PC cannot grant permission to open folders controlled by other PCs.","The switch carries frames between PCs. It has no control over the sharing settings inside each PC."],"check":{"prompt":"Two peers each manage their own folders. Sam needs access only to the folder shared by PC B. Where should permission be granted?","options":["On PC B","On Sam’s PC"],"key":0,"why":"PC B hosts the folder and checks who is allowed to open it."}}]},{"name":"Where processing happens","items":[{"prompt":"A library terminal runs a remote desktop. A reader sorts a large table in the remote spreadsheet. Where is the sort performed?","format":"choice","options":["On the switch carrying the display updates","On the server running the spreadsheet","On the terminal displaying the rows"],"key":1,"answer":"On the server running the spreadsheet","unit":"","hint":"Distinguish the device handling input from the machine running the application.","explanation":"The thin client sends the sort command to the server. The server performs the sort and sends back an updated display.","tips":["The switch moves frames containing display updates. It does not run the spreadsheet or sort the rows.",null,"The terminal shows the updated rows. The sort runs where the remote spreadsheet application is running."],"check":{"prompt":"A remote music editor runs on a studio server. A tablet sends commands and displays the result. Which device applies a new sound effect?","options":["The tablet","The studio server"],"key":1,"why":"The server runs the editing software and receives the tablet’s command to apply the effect."}},{"prompt":"A camera crew uses a thick client to edit footage kept on a server. Which observation best supports the description ‘thick client’?","format":"choice","options":["It can render a downloaded clip while disconnected.","It uses a network login to open the shared folder.","It has a large, high-resolution display."],"key":0,"answer":"It can render a downloaded clip while disconnected.","unit":"","hint":"Which observation tells you where the editing software actually runs?","explanation":"Rendering offline needs local processing. Both thin and thick clients can use a large display or log in to a server.","tips":[null,"A network login shows where the files are protected. It tells you little about where video editing runs.","Screen resolution measures display detail. A thin client can also show a sharp picture rendered elsewhere."],"check":{"prompt":"Which observation shows that a laptop calculates new lighting for a 3D model locally?","options":["It shows a detailed image sent by a remote computer","It recalculates shadows with every network link off"],"key":1,"why":"With no network link, the laptop must calculate the new shadows using its own hardware."}},{"prompt":"A pupil switches off all network links on a tablet. A drawing app still applies filters to a saved photo. Where are the filters computed?","format":"choice","options":["On the school file server","On the tablet","On the wireless access point"],"key":1,"answer":"On the tablet","unit":"","hint":"Which device can still read the photo and run the app?","explanation":"The tablet can process the image while disconnected. A server might store a copy later, but it cannot run this offline edit.","tips":["The server cannot receive a new edit request from a tablet with every network link switched off.",null,"The tablet has no radio link to the access point while offline. An access point normally forwards network traffic."],"check":{"prompt":"A laptop opens a saved spreadsheet, disconnects from every network and calculates new totals. Where are the totals calculated?","options":["On the laptop","On the shared file server"],"key":0,"why":"The laptop can process the saved data locally without exchanging any messages with the server."}},{"prompt":"A lab runs a simulation on a server. Thin clients display results. The network is fast but the server CPU is overloaded. What helps most?","format":"choice","options":["Fit faster CPUs to the thin clients","Increase the speed of the network switch","Increase the server’s processing power"],"key":2,"answer":"Increase the server’s processing power","unit":"","hint":"Which part carries out the simulation for the whole class?","explanation":"The server runs all the calculations. Faster client CPUs or links cannot remove a shortage of processing power there.","tips":["The thin clients display results. Faster processors there would leave the simulation running on the overloaded server.","The links are already fast enough. A switch cannot take over the simulation calculations from the server.",null],"check":{"prompt":"A design app runs on a powerful server. Its display updates reach a thin client slowly because the network link is saturated. What helps?","options":["Increase link capacity","Fit a faster server processor"],"key":0,"why":"The network is struggling to carry the display updates, so it needs more capacity."}}]}],"cards":[{"front":"How do computers share files in a peer-to-peer network?","back":"Each peer can request files from another computer or supply its own shared files directly. No dedicated file server is needed."},{"front":"A lab needs one set of user permissions and one nightly backup for all project files. Which model fits and why?","back":"Client–server. Store the projects on a file server so an administrator can manage permissions and back up all files centrally."},{"front":"A thin client displays a spreadsheet running on a server. Trace what happens when the user edits a cell.","back":"The thin client sends the edit to the server. The server runs the spreadsheet, recalculates the values and sends the updated display back."},{"front":"A laptop downloads files from a server but edits them locally while offline. Must it be a thin client?","back":"No. Processing files locally is typical of a thick client. Using a server for storage alone does not make a device a thin client."}]},{"name":"Network topologies","skills":[{"name":"Bus transmission","items":[{"prompt":"A, B and C share a bus. A sends a unicast frame to C. What happens at B under normal operation?","format":"choice","options":["B sees no signal because the frame is addressed to C.","B must receive and retransmit the frame for C to get it.","B sees the frame but discards it after checking the destination."],"key":2,"answer":"B sees the frame but discards it after checking the destination.","unit":"","hint":"Distinguish a signal reaching a network card from that card accepting a frame.","explanation":"The signal travels along the common cable. B’s network card checks the destination MAC address and discards the frame because it is for C.","tips":["An address controls which device accepts the frame. The signal itself still travels past B on the shared cable.","The common cable carries the signal onwards to C. B can ignore the frame without repeating it.",null],"check":{"prompt":"P, Q and R share an Ethernet bus. P sends a frame addressed only to Q. Which device normally accepts the frame for processing?","options":["Q only","Both Q and R"],"key":0,"why":"Both devices see the signal, but only Q finds its address in the frame’s destination field."}},{"prompt":"A technician removes a terminator from one end of a coaxial Ethernet bus. Why might stations now receive damaged frames?","format":"choice","options":["Stations can transmit only towards the remaining terminator.","Frames lose their destination addresses at the end.","Signals can reflect from the cable end and interfere."],"key":2,"answer":"Signals can reflect from the cable end and interfere.","unit":"","hint":"Think about what happens to an electrical signal at the end of the backbone.","explanation":"A terminator absorbs the arriving signal. Without it, a reflected signal can overlap later transmissions on the shared cable and corrupt them.","tips":["A terminator absorbs a signal at the end of the cable. Removing one does not make transmission one-way.","The destination address is part of the frame. A terminator acts on the whole electrical signal.",null],"check":{"prompt":"A technician fits a terminator to the far end of a coaxial bus. What should happen to a signal reaching that end?","options":["It is sent back down the cable","Its energy is absorbed"],"key":1,"why":"Absorbing the signal prevents it from reflecting back into later transmissions."}},{"prompt":"A lab PC is halfway along a classic coaxial bus. It sends a frame to the PC at the left end. Which way does the signal travel?","format":"choice","options":["To the left first, then back to the right","Towards both ends","Only to the left"],"key":1,"answer":"Towards both ends","unit":"","hint":"Does the cable itself read the address on the frame?","explanation":"The signal spreads in both directions from the sender. The destination address tells devices which one should accept it.","tips":["A properly terminated bus absorbs the signal at the left end. The signal on the right starts at the sender too.",null,"The address identifies the receiver. It cannot direct a signal along just one side of a shared cable."],"check":{"prompt":"J is to the left of K on a shared bus and L is to its right. K sends a frame to L. Does a signal also reach J?","options":["Yes, J sees the signal","No, only L sees the signal"],"key":0,"why":"The signal spreads in both directions from K even though only L should accept the frame."}},{"prompt":"On a bus, PCs are attached along one continuous cable. A PC in the middle powers off. The cable and both terminators stay intact. What happens?","format":"choice","options":["The other PCs can still exchange frames.","Frames stop at the PC that is off.","The bus splits into two separate networks."],"key":0,"answer":"The other PCs can still exchange frames.","unit":"","hint":"Does each PC have to pass the signal on to its neighbour?","explanation":"The signal travels along the shared cable. It does not need a powered PC at each connection to relay it.","tips":[null,"The middle PC is attached to the cable. It does not have to forward a frame for it to reach the next PC.","The cable is still continuous. Switching off an attached device leaves the route along the cable intact."],"check":{"prompt":"Three PCs share a bus. Which event breaks the path between the PCs at opposite ends of the cable?","options":["The middle PC shuts down with all cables intact","The main cable is cut beside the middle PC"],"key":1,"why":"Cutting the shared cable leaves a gap that the signal cannot cross."}}]},{"name":"Star and hybrid faults","items":[{"prompt":"Four PCs each have their own cable to one switch in a star. Which single fault would stop every pair of PCs communicating?","format":"choice","options":["The central switch loses power.","One workstation’s cable breaks.","One workstation’s network card fails."],"key":0,"answer":"The central switch loses power.","unit":"","hint":"Trace a path between two PCs that are still powered on.","explanation":"All paths in this star pass through the switch. A broken spoke or a failed network card isolates one PC while the other three can still exchange frames.","tips":[null,"Every workstation has its own cable. The three unaffected workstations can still use their links to the switch.","A failed network card stops that workstation from sending or receiving. The central switch can still serve the others."],"check":{"prompt":"Five tills each use a separate cable to one switch. One till’s cable is unplugged. How many tills can still exchange data with each other?","options":["0 tills","4 tills"],"key":1,"why":"The four other tills each retain a working link to the switch."}},{"prompt":"A hybrid network has three room switches joined in a line A–B–C. PCs form a star in each room. The A–B link breaks. Which exchange still works?","format":"choice","options":["A PC in A sends a file to a PC in C.","A PC in B sends a file to a PC in C.","A PC in B sends a file to a PC in A."],"key":1,"answer":"A PC in B sends a file to a PC in C.","unit":"","hint":"Remove one line from the diagram. Which room switches are still joined?","explanation":"B and C still have a direct link. Room A keeps its own star, but its only route to the rest of the network has failed.","tips":["The only path from A to C starts with the broken A–B link. A cannot reach B to continue towards C.",null,"The B–A transfer needs the same broken cable as a transfer from A to B. The fault blocks both directions."],"check":{"prompt":"Room switches form a line P–Q–R. The Q–R cable fails. Which computers can still exchange files?","options":["Two PCs on the working switch in room R","A PC in room P and a PC in room R"],"key":0,"why":"Traffic inside room R stays on its switch, while traffic from P would need the broken link."}},{"prompt":"In a wired star each desk has one cable to a switch. Only desk 3 loses its link. All other desks still communicate. Which fault fits?","format":"choice","options":["The cable at desk 5 has been cut.","The central switch has lost all power.","The cable at desk 3 has come loose."],"key":2,"answer":"The cable at desk 3 has come loose.","unit":"","hint":"Match the number of affected desks to the part that failed.","explanation":"A loose cable isolates its own desk. If the switch lost all power, none of the desks could use it.","tips":["Desk 5 has its own cable. Cutting it would isolate desk 5 and leave the connection at desk 3 in place.","Every desk depends on that switch. The other desks could not keep communicating if it had lost all power.",null],"check":{"prompt":"A star connects six PCs to one switch. No pair of PCs can exchange frames. Which single failure fits?","options":["The switch has lost power","One PC’s cable is unplugged"],"key":0,"why":"Every route between the PCs goes through the switch, so losing it interrupts all six connections."}},{"prompt":"Three labs each have a star around a switch. The switches form a triangle. Link A–C fails. With rerouting available, how can A still reach C?","format":"choice","options":["Directly over the failed A–C cable","It cannot reach C until A–C is repaired.","Through B using A–B and B–C"],"key":2,"answer":"Through B using A–B and B–C","unit":"","hint":"Sketch the three switches and cross out the broken link.","explanation":"The triangle leaves a second path through B. The individual stars can use that path to reach the other labs.","tips":["A failed cable cannot carry frames. Look for two working links that meet at the third switch.","Routing can use more than one link. Check whether both ends of the failed cable still have a route to B.",null],"check":{"prompt":"X, Y and Z have links XY, YZ and XZ. Only XY fails and rerouting is available. Which route can carry data from Y to X?","options":["Y directly to X","Y to Z to X"],"key":1,"why":"Links YZ and ZX both work, so Z can forward the data between Y and X."}}]},{"name":"Mesh links","items":[{"prompt":"Four weather stations form a full mesh. Each pair shares one two-way link. How many links are there?","format":"choice","options":["6 links","12 links","4 links"],"key":0,"answer":"6 links","unit":"","hint":"If you count the links at each station, how often do you count one cable?","explanation":"Each of four stations connects to three others. That gives 12 endpoints. Each link joins two endpoints, so there are 12 ÷ 2 = 6 links.","tips":[null,"Counting three links from each station counts each cable at both ends. Count each pair of stations once.","Four is the number of stations. In a full mesh, each station needs a separate link to every other station."],"check":{"prompt":"Cameras A, B and C form a full mesh with one two-way cable per pair. How many cables are needed?","options":["6 cables","3 cables"],"key":1,"why":"The three pairs are AB, AC and BC, and each pair shares one cable for both directions."}},{"prompt":"A full mesh joins five routers. A sixth router must have a direct link to every other router. How many extra two-way links are needed?","format":"choice","options":["15 links","5 links","6 links"],"key":1,"answer":"5 links","unit":"","hint":"Keep all existing links in place. Count the neighbours of the new router.","explanation":"The new router needs one direct link to each of the five existing routers. The completed mesh has 15 links in total, but ten were already there.","tips":["Fifteen counts every link in the finished mesh. The links between the five original routers are already in place.",null,"There are six routers after the change. The new router needs a link to every router except itself."],"check":{"prompt":"Three offices already form a full mesh. A fourth joins. With one two-way link per pair in the final mesh, how many new links are needed?","options":["3 new links","6 new links"],"key":0,"why":"Only the three links from the new office to the original offices need installing."}},{"prompt":"Four school buildings need a full mesh. They already have links AB, AC, AD, BC and CD. Which direct link is missing?","format":"choice","options":["BD","CD","AB"],"key":0,"answer":"BD","unit":"","hint":"List the neighbours of each building. Does each have a link to all three others?","explanation":"B has direct links to A and C but none to D. Adding BD completes the mesh.","tips":[null,"CD is already listed. A second cable between C and D would leave an unconnected pair elsewhere.","AB is already in place. Try listing the neighbours of B to see which building it cannot reach directly."],"check":{"prompt":"Three sites P, Q and R already have two-way links PQ and PR. Which link would complete a full mesh?","options":["QP","QR"],"key":1,"why":"PQ already works in both directions, so the only pair without a direct link is Q and R."}},{"prompt":"Six routers form a full mesh with one link per pair. One router and its links are removed. How many direct links does each remaining router have?","format":"choice","options":["10 links","5 links","4 links"],"key":2,"answer":"4 links","unit":"","hint":"Count the other routers that one remaining router can reach directly.","explanation":"Five routers remain. Each connects to the other four. Ten is the number of links across the whole remaining mesh.","tips":["Ten is the number of links in the whole remaining mesh. Focus on the links that touch one router.","Five routers remain, but one of them is the router you are counting from. It has no link to itself.",null],"check":{"prompt":"Four servers form a full mesh with one link per pair. One server and its links are removed. How many links now touch each remaining server?","options":["2 links","3 links"],"key":0,"why":"Three servers remain and each has a direct link to the other two."}}]}],"cards":[{"front":"On a bus network, how does a workstation decide whether to accept a unicast frame?","back":"The signal travels along the shared backbone. Each network interface checks the destination MAC address. The matching interface accepts the frame and others normally discard it."},{"front":"A classroom needs one faulty workstation cable to affect only that station. Which topology fits, and what failure could affect everyone?","back":"Use a star. Each workstation has its own cable to the central switch. A broken cable affects one station, but a failed switch can disconnect them all."},{"front":"How many bidirectional links connect six nodes in a full mesh? How many more are needed for a seventh node?","back":"15 links. Six nodes each connect to five others, counting every link twice, so 6 × 5 ÷ 2 = 15. A seventh node needs six additional links."},{"front":"Two star networks have a single link between their switches. Does this hybrid design provide a backup route between rooms?","back":"No. All traffic between rooms uses the same link. If it fails, each star may still work locally but the rooms cannot communicate."}]},{"name":"Network hardware","skills":[{"name":"Forwarding frames","items":[{"prompt":"A switch receives a frame from PC X on port 1. Its table lists PC Y on port 3. The frame is addressed to Y. What does the switch do?","format":"choice","options":["Learn Y on port 1 and forward only to port 3","Learn X on port 1 and forward only to port 3","Learn X on port 1 and send to every other port"],"key":1,"answer":"Learn X on port 1 and forward only to port 3","unit":"","hint":"Separate the source address used for learning from the address used for forwarding.","explanation":"The source MAC tells the switch where X is. The destination MAC already has an entry for port 3, so the switch sends the frame down that port only.","tips":["Y is the receiver. Port 1 tells the switch where the frame came from, so the new entry belongs to X.",null,"The switch already has an entry for Y. Sending copies to other ports would waste bandwidth on those links."],"check":{"prompt":"A switch learned a printer's MAC address on port 6 when the printer sent a frame. A reply arrives on port 2. Which port should carry it out?","options":["Port 6","Port 2"],"key":0,"why":"The switch looks up the receiver in its table and sends the frame out of the port listed for the printer."}},{"prompt":"Two Ethernet segments share a link. Which device can learn MAC addresses and keep traffic between two known hosts on the same segment from crossing the link?","format":"choice","options":["A hub","A repeater","A bridge"],"key":2,"answer":"A bridge","unit":"","hint":"The device must decide whether to forward a frame by reading its destination.","explanation":"A bridge checks its MAC address table and filters local traffic. A repeater or hub regenerates signals without making a forwarding decision for each destination.","tips":["A hub repeats signals on its other ports, even when the sender and receiver are on the same side of the link.","A repeater restores a signal so it can travel further. It has no MAC table to decide which frames to filter.",null],"check":{"prompt":"A bridge links two workshops. Its table places the sender in one workshop and the receiver in the other. Should it forward the frame?","options":["Yes, across the bridge","No, keep it in the first workshop"],"key":0,"why":"The receiver is on the other segment, so the frame must cross the bridge to reach it."}},{"prompt":"The school moves a PC from switch port 2 to port 7. The PC sends a frame. How can the switch update its entry for that PC?","format":"choice","options":["Pair the destination MAC address with port 7","Keep the source MAC address on port 2","Pair the source MAC address with port 7"],"key":2,"answer":"Pair the source MAC address with port 7","unit":"","hint":"Which address belongs to the device that just sent the frame?","explanation":"The switch learns a sender’s location from the source MAC address and the port where the frame arrived.","tips":["The destination identifies the receiver. This frame shows where the sending PC is connected.","Port 2 is the PC's old location. The switch has just received a frame from that PC on a different port.",null],"check":{"prompt":"A camera sends a frame to a recorder through a switch with an empty table. Whose MAC address can the switch learn from this frame?","options":["The recorder's","The camera's"],"key":1,"why":"The frame arrives from the camera, so the switch can match the camera's source MAC address to the incoming port."}},{"prompt":"A switch has four active ports on one LAN. A frame arrives on port 1 for a single MAC address absent from its table. Which ports normally send it on?","format":"choice","options":["Ports 2, 3 and 4","No ports until the address is learned","Port 1 only"],"key":0,"answer":"Ports 2, 3 and 4","unit":"","hint":"Which ports could lead to a receiver whose location is unknown?","explanation":"The switch copies the frame to every other port on that LAN. The receiver may be behind any of them.","tips":[null,"Waiting would leave the receiver unaware of the frame. The switch can send copies while the destination's port is unknown.","Port 1 leads back to the sender's segment. Repeating the frame there would miss receivers on all the other ports."],"check":{"prompt":"A switch has five active ports on one LAN. A frame for an unknown MAC address arrives on port 3. How many ports forward a copy?","options":["5","4"],"key":1,"why":"The switch excludes the incoming port, leaving ports 1, 2, 4 and 5 to forward the frame."}}]},{"name":"Connecting a device","items":[{"prompt":"A café has a wired LAN. Tablets already have Wi-Fi adapters. What should the café connect to its switch to let the tablets join that LAN by radio?","format":"choice","options":["A second wired Ethernet switch","A wireless access point","A wired Ethernet repeater"],"key":1,"answer":"A wireless access point","unit":"","hint":"Which end of the link still needs to send and receive radio signals?","explanation":"The access point links wireless stations to the wired LAN. A second wired switch or repeater still leaves the tablets without a radio link.","tips":["A wired switch adds Ethernet ports. The tablets need a device that exchanges radio signals with them.",null,"A wired repeater extends a cable signal. The last link to each tablet must work over the air."],"check":{"prompt":"An Ethernet cable runs from a clinic's LAN to a ward beyond Wi-Fi range. What can staff connect to the cable to provide Wi-Fi there?","options":["A wired hub","An access point"],"key":1,"why":"An access point connects devices in the ward by radio and carries their traffic back over the cable."}},{"prompt":"A desktop has only a wired network card. Laptops nearby use the office Wi-Fi. Which addition lets the desktop join the same network without a cable?","format":"choice","options":["A wireless network interface card","A modem for the office telephone line","A second wired network interface card"],"key":0,"answer":"A wireless network interface card","unit":"","hint":"The office already provides Wi-Fi. Which part is missing at the desktop?","explanation":"A wireless network interface card lets the desktop exchange radio signals with the existing access point. A telephone modem connects to a different medium.","tips":[null,"A telephone modem exchanges signals over a phone line. The desktop needs a radio link to the office Wi-Fi.","A second wired card gives the desktop another cable connection. Neither card could transmit over Wi-Fi."],"check":{"prompt":"A theatre already has an access point beside its stage. A new lighting desk has only a wired port. Where is a Wi-Fi adapter needed?","options":["On the existing access point","On the lighting desk"],"key":1,"why":"The access point already provides the radio link on the network side, so the lighting desk needs its own wireless interface."}},{"prompt":"A thin laptop has Wi-Fi and USB ports but no Ethernet socket. The exam room allows only wired Ethernet. What lets it use the cable?","format":"choice","options":["A wireless access point","A USB Ethernet adapter","A USB Wi-Fi adapter"],"key":1,"answer":"A USB Ethernet adapter","unit":"","hint":"Match the laptop’s available port to the required network medium.","explanation":"A USB Ethernet adapter adds a wired network interface. The other devices provide wireless connections.","tips":["An access point would connect the laptop by radio, which the room rules exclude.",null,"The laptop already supports Wi-Fi. This adapter would still leave the Ethernet cable without a socket."],"check":{"prompt":"A laptop has a USB Ethernet adapter and must use a wired LAN. What should connect the adapter to a nearby switch?","options":["An Ethernet cable","A Wi-Fi link"],"key":0,"why":"The adapter provides the Ethernet socket for a cable that runs directly to a switch port."}},{"prompt":"A school PC is sending a frame over Ethernet. What does its wired network interface card do?","format":"choice","options":["Choose a route between distant networks","Look up a website’s IP address in DNS","Transmit the frame as signals on the cable"],"key":2,"answer":"Transmit the frame as signals on the cable","unit":"","hint":"Focus on the connection between the PC and its cable.","explanation":"The network interface sends the frame over the physical link. A router selects routes and DNS handles name lookups.","tips":["Routing uses a table to decide where a packet goes next. The card handles transmission on its attached link.","A DNS lookup finds an IP address for a name. The card can carry that request, but it does not perform the lookup.",null],"check":{"prompt":"A PC has chosen its gateway and built an Ethernet frame. What turns that frame into signals on the copper link to the switch?","options":["The PC's network interface card","The gateway's routing table"],"key":0,"why":"The PC's network interface sends the bits as electrical signals before the frame reaches any other device."}}]},{"name":"Routing a packet","items":[{"prompt":"A laptop sends a packet to a server on another network via its default gateway. Whose MAC address is the destination in the first Ethernet frame?","format":"choice","options":["The interface of the remote server","The local interface of the gateway router","The management interface of the local switch"],"key":1,"answer":"The local interface of the gateway router","unit":"","hint":"An Ethernet frame carries the packet across just the first local link.","explanation":"The next hop is the local router, so the frame uses that interface’s MAC address. The packet inside still carries the remote server’s destination IP address.","tips":["The server is beyond the local Ethernet link. Its MAC address is only useful on the server's own local network.",null,"The switch reads the address to forward the frame. Its management interface is for traffic addressed to the switch itself."],"check":{"prompt":"A desktop sends a packet to a remote server through a router. Which address identifies the final destination inside the IP packet?","options":["The local router's IP address","The server's IP address"],"key":1,"why":"The router is the next stop on the path, while the packet identifies the server as its final destination."}},{"prompt":"A router receives a packet bound for a different network. Which information does it normally compare with its routing table to choose the next hop?","format":"choice","options":["The packet’s destination IP address","The incoming frame’s source MAC address","The incoming frame’s destination MAC address"],"key":0,"answer":"The packet’s destination IP address","unit":"","hint":"The incoming frame has reached its local destination. What still identifies the remote host?","explanation":"The router matches the destination IP against network prefixes in its routing table. It can then put the packet into a new frame for the next link.","tips":[null,"The source MAC identifies the sender on the previous link. It cannot tell the router which network the packet is heading for.","The frame was addressed to this router on the incoming link. That MAC address says nothing about the remaining route."],"check":{"prompt":"A router reaches a lab via port 2 and a library via port 3. A packet from the lab has a destination IP in the library. Which port should it use?","options":["Port 2","Port 3"],"key":1,"why":"The destination IP belongs to the library network, so the router selects port 3 even though the packet came from the lab."}},{"prompt":"A router forwards a lab PC’s packet to a remote server without translating addresses. Which destination IP does the packet carry on the next link?","format":"choice","options":["The router’s own IP address","The remote server’s IP address","The sending PC’s IP address"],"key":1,"answer":"The remote server’s IP address","unit":"","hint":"Separate the packet’s final destination from the next stop on its route.","explanation":"The destination IP stays with the packet across this router. The next link uses a new frame for delivery to the next device.","tips":["The router handles one step of the journey. Setting its own IP as the destination would address the packet to the router.",null,"The sending PC's IP is the source. Using it as the destination would direct the packet back towards the PC."],"check":{"prompt":"A router forwards a packet between two Ethernet links without changing IP addresses. Which destination field changes for the new link?","options":["The Ethernet frame's MAC address","The packet's IP address"],"key":0,"why":"The router builds a new frame for its next neighbour while keeping the packet addressed to the same final host."}},{"prompt":"A lab PC sends local traffic directly and all other traffic to its gateway. The gateway goes offline. Which device can the PC still reach?","format":"choice","options":["A public web server on the Internet","A server on a different school subnet","A working printer on its own subnet"],"key":2,"answer":"A working printer on its own subnet","unit":"","hint":"Which destination uses the direct route?","explanation":"The PC can send frames directly to the local printer. Both other destinations require the missing gateway.","tips":["The public server is outside the local subnet. Reaching it requires the gateway that is offline.","A different subnet needs a route through the gateway even if both subnets belong to the same school.",null],"check":{"prompt":"A shop's only router fails. The local switch still works. Can two tills on the same Ethernet subnet exchange files directly?","options":["Yes, through the switch","No, every transfer needs a router"],"key":0,"why":"Both tills are on the same subnet, so the switch can carry their frames without a route to another network."}}]}],"cards":[{"front":"Which address does a switch use to forward a known unicast frame, and how does it learn its forwarding table?","back":"It looks up the destination MAC address to choose the output port. It learns entries by recording each incoming frame’s source MAC address and input port."},{"front":"A school wants tablets to join its existing wired LAN by radio. What hardware is needed at the tablet and on the LAN?","back":"A wireless network interface card (WNIC) on each tablet and a wireless access point (WAP) connected to the LAN. The WAP forwards frames between wireless and wired devices."},{"front":"A PC sends a packet off its subnet. Which device receives the first local frame, and how does that device choose the next hop?","back":"The PC sends the frame to its default gateway using the router’s MAC address. The router looks up the packet’s destination IP address in its routing table to choose the next hop or interface."},{"front":"A repeater is installed to stop local traffic crossing between two LAN segments. Why will it fail, and which device can filter the frames?","back":"A repeater regenerates signals without checking destinations. A bridge checks MAC addresses and filters out frames that can stay on their own segment."}]},{"name":"Wired and wireless media","skills":[{"name":"Copper and fibre","items":[{"prompt":"A cable must cross a factory floor near motors that cause strong electromagnetic interference. Which link is least affected?","format":"choice","options":["Twisted-pair copper carrying electrical signals","Coaxial copper carrying electrical signals","Optical fibre carrying pulses of light"],"key":2,"answer":"Optical fibre carrying pulses of light","unit":"","hint":"Which signal can travel along the cable without relying on an electrical current?","explanation":"Fibre carries light, so electrical noise from the motors does not interfere with the signal in the fibre. Twisting or shielding can reduce noise in copper links.","tips":["Twisting helps cancel interference, but strong motor noise can still affect the electrical signal in the wires.","A coaxial shield reduces electrical interference. The copper core still carries an electrical signal that noise can disturb.",null],"check":{"prompt":"A data cable for a railway signal must run alongside power lines. Which type of signal in the cable is less vulnerable to electrical interference?","options":["Electrical pulses","Light pulses"],"key":1,"why":"Light travelling inside a fibre is unaffected by electrical noise from nearby power lines."}},{"prompt":"A desk PC and a switch have spare copper Ethernet ports. The 5 m route is free of interference. Why choose twisted pair over fibre for this link?","format":"choice","options":["It plugs into both devices without optical converters.","It carries light and ignores all electrical interference.","It supports longer cable runs than fibre at the same speed."],"key":0,"answer":"It plugs into both devices without optical converters.","unit":"","hint":"Consider the existing ports and the hardware each option needs.","explanation":"A copper patch cable uses both existing ports. Fibre would need compatible optical interfaces or converters, adding equipment for a very short run.","tips":[null,"Twisted pairs carry electrical signals. Twisting reduces the effect of noise but cannot eliminate all interference.","The route is only 5 m. Fibre generally reaches further, but extra reach is of little benefit on this desk link."],"check":{"prompt":"A fibre cable must join two devices that only have copper Ethernet ports. What extra equipment is needed at each end?","options":["A converter between electrical and optical signals","A longer copper patch lead"],"key":0,"why":"A converter allows each copper port to exchange electrical signals with equipment that sends and receives light in the fibre."}},{"prompt":"A school needs one 250 m cable run with no equipment in between. Its copper kit supports up to 100 m and its fibre kit up to 500 m. Which fits?","format":"choice","options":["One copper link","Two 125 m copper cables joined end to end","One fibre link"],"key":2,"answer":"One fibre link","unit":"","hint":"Compare the whole distance between powered devices with each limit.","explanation":"The 250 m run is within the fibre limit. Joining copper cables does not regenerate the signal or reset the 100 m limit.","tips":["The copper kit is rated for 100 m. One 250 m run would exceed that limit by 150 m.","Each 125 m cable already exceeds the 100 m limit. A simple join also leaves the full 250 m as one signal path.",null],"check":{"prompt":"A 160 m copper route allows 100 m per link. Which device halfway along can receive a frame and send it onwards as a fresh signal?","options":["A powered Ethernet switch","A passive cable joiner"],"key":0,"why":"The switch creates two separate 80 m links within the limit, whereas a passive join leaves a single 160 m run."}},{"prompt":"A school link changes from twisted pair to optical fibre. What changes in the way the cable carries bits?","format":"choice","options":["Light pulses are replaced by electrical signals.","Electrical signals are replaced by light pulses.","Radio waves replace the signals in copper."],"key":1,"answer":"Electrical signals are replaced by light pulses.","unit":"","hint":"Think about the material carrying the signal in each cable.","explanation":"Copper carries changing electrical signals. Optical fibre guides light along the cable.","tips":["That describes moving from fibre to copper. The school is replacing the copper cable.",null,"Radio waves carry wireless traffic. The replacement here is a cable that guides light."],"check":{"prompt":"A receiver at the end of a fibre link passes data to a copper Ethernet port. What conversion must it perform?","options":["Electrical signals into light","Light into electrical signals"],"key":1,"why":"The incoming fibre delivers light pulses and the outgoing copper port needs electrical signals."}}]},{"name":"Wireless access","items":[{"prompt":"A museum moves its ticket desks to different rooms each week. All rooms have good Wi-Fi. Which benefit of Wi-Fi matters most here?","format":"choice","options":["The desks can keep working if all access points fail.","Each desk gets a dedicated share of the radio channel.","The desks can move without rerouting data cables."],"key":2,"answer":"The desks can move without rerouting data cables.","unit":"","hint":"What work would staff have to repeat after moving a wired desk?","explanation":"Wi-Fi uses radio waves, so moving a desk need not involve moving a cable. Nearby devices can share airtime, and the desks still need a working access point.","tips":["The desks rely on the access points to reach the museum LAN. Losing every access point would break that link.","Nearby desks can share airtime on one channel. Moving a desk does not reserve any of that airtime for it.",null],"check":{"prompt":"Stock checkers carry tablets between aisles with good Wi-Fi. What advantage does Wi-Fi give them over a fixed Ethernet cable?","options":["Exclusive use of a radio channel","Freedom to move while connected"],"key":1,"why":"The tablets exchange signals with access points as workers move around, while other users can still share the channel."}},{"prompt":"A hall’s Wi-Fi works well when empty. During a show, 100 phones stream through one radio channel. The wired uplink has spare capacity. Why might each phone slow down?","format":"choice","options":["More phones must share the same amount of airtime.","The phones are each assigned a dedicated frequency.","The wired uplink must reduce its line speed for every phone."],"key":0,"answer":"More phones must share the same amount of airtime.","unit":"","hint":"Look for the part of the path where devices compete to transmit.","explanation":"Only so much data can cross a shared radio channel each second. More active users leave less airtime per phone even if the wired link can carry more traffic.","tips":[null,"The phones are all using one radio channel. Each extra stream creates more demand for time on it.","The wired link has spare capacity. More phones can increase its traffic without changing the link's line speed."],"check":{"prompt":"Two laptops share a busy Wi-Fi channel with several cameras. What resource becomes more available to the laptops when the cameras stop sending?","options":["The wired link's maximum speed","Time to transmit on the channel"],"key":1,"why":"Once the cameras stop transmitting, the laptops can use more of the same channel's airtime."}},{"prompt":"A tablet has a strong Wi-Fi signal in the library but a weak one behind a thick concrete wall. Other devices are idle. What is the likely cause?","format":"choice","options":["Too many users share the channel.","The wall weakens the radio signal.","The Internet service is too slow."],"key":1,"answer":"The wall weakens the radio signal.","unit":"","hint":"What changes along the path from the access point to the tablet?","explanation":"A wall can absorb or reflect radio waves. A slow Internet service would not explain a drop in local signal strength.","tips":["The other devices are idle. Competition for airtime would affect transfer speed more directly than received signal strength.",null,"The signal indicator measures the radio link to the access point. It can stay strong even if the Internet service is slow."],"check":{"prompt":"A scanner loses Wi-Fi signal strength when a metal door closes between it and the access point. Which change targets the cause?","options":["Move the access point to the scanner's side","Increase the Internet service speed"],"key":0,"why":"Putting both devices on the same side removes the metal barrier from the radio path."}},{"prompt":"Two classrooms use the same Wi-Fi channel. Local transfers slow down when both rooms are busy. Other channels are clear. What could help?","format":"choice","options":["Increase the school’s Internet speed","Use separate, non-overlapping channels","Give both networks the same name"],"key":1,"answer":"Use separate, non-overlapping channels","unit":"","hint":"Think about which radio transmissions have to wait for one another.","explanation":"Nearby devices using one channel share airtime. Separate channels let the rooms transmit with less competition.","tips":["These transfers stay inside the school. A faster Internet connection would leave the two rooms sharing one radio channel.",null,"The network name helps users identify Wi-Fi. Renaming it leaves the radio frequencies in use unchanged."],"check":{"prompt":"Two nearby access points have different names but share one busy channel. A clear, non-overlapping channel is available. What helps most?","options":["Move one access point to the clear channel","Rename one of the networks again"],"key":0,"why":"Separate channels let nearby devices send at the same time with less competition for airtime."}}]},{"name":"Long-distance links","items":[{"prompt":"A new tower blocks the direct path between two rooftop microwave dishes. Which change most directly restores a clear signal path?","format":"choice","options":["Install a faster switch at each end of the link.","Fit a relay with a clear view of both dishes.","Increase the data rate on the blocked link."],"key":1,"answer":"Fit a relay with a clear view of both dishes.","unit":"","hint":"Identify the physical obstacle before considering how many bits can be sent.","explanation":"Directional microwave links usually need line of sight. A relay can create two clear paths around the tower. Faster switches leave the obstacle in place.","tips":["A switch passes frames along links. It cannot clear the obstructed radio path between the rooftops.",null,"A higher data rate changes how many bits are sent each second. It leaves the tower in the signal path."],"check":{"prompt":"A ridge blocks a direct microwave link between two villages. Which site could carry a two-stage link using one relay?","options":["A hilltop visible from both villages","A field visible from only one village"],"key":0,"why":"Each village needs an unobstructed path to the relay so a signal can travel over both stages."}},{"prompt":"A satellite link has a one-way signal delay of 240 ms. What is the shortest time for a request and its reply over the same path, ignoring all other delays?","format":"choice","options":["480 ms","240 ms","120 ms"],"key":0,"answer":"480 ms","unit":"","hint":"Trace the outward journey and the return journey separately.","explanation":"The request takes 240 ms to reach the far end. The reply takes another 240 ms, so the minimum round trip is 480 ms.","tips":[null,"That covers the outward journey only. A reply must also travel from the far end back to the sender.","Halving a round trip would give a one-way delay. The supplied time already measures one direction."],"check":{"prompt":"A request and its reply take 60 ms in total. Both paths take the same time and processing is instant. How long is one journey?","options":["120 ms","30 ms"],"key":1,"why":"The 60 ms covers two equal journeys, so each takes 60 ÷ 2 = 30 ms."}},{"prompt":"Two schools can link by direct microwave over 5 km or by satellite over 72,000 km. At the same signal speed, which path has less travel delay?","format":"choice","options":["The satellite link","Both have the same delay.","The direct microwave link"],"key":2,"answer":"The direct microwave link","unit":"","hint":"Which quantity still differs when the signals travel at equal speed?","explanation":"Travel time is distance divided by signal speed. The trip up to a satellite and back covers a much longer distance.","tips":["The satellite path is much longer. At the same speed the signal needs more time to travel that extra distance.","Equal speed gives equal delay only for equal distances. The two routes cover very different distances.",null],"check":{"prompt":"One radio path is 30 km long and another is 10 km. Signals travel at the same speed. How do the travel times compare?","options":["The 30 km path takes three times as long","Both take the same time"],"key":0,"why":"At a fixed speed, tripling the distance from 10 km to 30 km also triples the travel time."}},{"prompt":"A field station has a satellite link with a high data rate but a long delay each way. Which school activity is least affected by the delay?","format":"choice","options":["Playing a live duet with the music room","Controlling a robot by live video","Uploading weather records overnight"],"key":2,"answer":"Uploading weather records overnight","unit":"","hint":"Which task can finish without a quick response from the other end?","explanation":"An overnight upload can tolerate a wait. Musicians and robot operators depend on rapid feedback to stay in time.","tips":["A duet depends on each player hearing the other's notes promptly. A long delay makes it hard to keep the same beat.","The operator must see what the robot did before adjusting its movement. Delay affects both the video and the next command.",null],"check":{"prompt":"A research ship has a fast connection with a long round-trip delay. Which task is more sensitive to that delay?","options":["Sending a report due tomorrow","A live conversation with the port"],"key":1,"why":"Each speaker needs a prompt reply to take turns naturally, while a report can arrive after a short wait."}}]}],"cards":[{"front":"What carries data through copper cable, optical fibre and Wi-Fi respectively?","back":"Copper carries electrical signals. Optical fibre carries light pulses. Wi-Fi uses radio waves."},{"front":"Two buildings need a high-capacity link near motors that cause electrical interference. Choose a cable and give one trade-off.","back":"Use optical fibre. It supports high bandwidth and electrical interference does not affect its light pulses. Specialist splicing equipment and skills can make installation costly."},{"front":"A signal takes 240 ms to reach a satellite ground station. A reply takes the same route. Ignoring processing time, what is the minimum round trip?","back":"480 ms. Count both the outward and return journeys, each taking 240 ms."},{"front":"Two rooftop microwave dishes face each other but a hill blocks the path. Why might buying a higher-bandwidth link alone fail?","back":"Directional microwave links usually need line of sight. Extra bandwidth cannot remove the obstruction. Raise the dishes or add a relay station to give each link a clear path."}]},{"name":"Ethernet and collisions","skills":[{"name":"Carrier sensing","items":[{"prompt":"A PC on a shared half-duplex Ethernet segment has a frame ready. It senses another transmission. What should it do?","format":"choice","options":["Start transmitting and check for a collision later","Send a jam signal to interrupt the transmission","Wait for an idle medium and the required gap"],"key":2,"answer":"Wait for an idle medium and the required gap","unit":"","hint":"Another station is already transmitting. Has there been a collision yet?","explanation":"Carrier sensing tells the PC that the medium is busy. It waits until the line is idle and the required gap has elapsed. There is no collision to signal.","tips":["The cable is already busy. Sending now would overlap a transmission that the PC can detect before it starts.","A jam signal warns of a collision that has occurred. The PC has heard another sender but has yet to send anything itself.",null],"check":{"prompt":"A terminal on shared half-duplex Ethernet hears a frame end. The required gap is still running. Can it begin its own frame now?","options":["Yes, the previous frame has ended","No, it must wait for the gap to finish"],"key":1,"why":"The gap gives devices time between frames, so a sender waits for the full gap even when the cable is idle."}},{"prompt":"A recorder on shared half-duplex Ethernet senses an idle cable. The required gap has elapsed. What should it do as it sends the frame?","format":"choice","options":["Ignore other signals until the frame ends","Monitor the medium for signs of a collision","Ask the switch to reserve the cable"],"key":1,"answer":"Monitor the medium for signs of a collision","unit":"","hint":"Hearing silence before sending does not guarantee silence a moment later.","explanation":"The recorder can start sending, but must still detect collisions during transmission. Another station may have started before its signal reached the recorder.","tips":["An idle reading only describes that instant. Another station's signal may reach the recorder after it begins sending.",null,"Access to this shared cable is decided by listening for traffic. There is no switch reserving a turn for the recorder."],"check":{"prompt":"On shared half-duplex Ethernet, a camera senses silence and starts sending. Can a collision still occur before it finishes?","options":["No, sensing silence reserves the cable","Yes, another signal may still be on its way"],"key":1,"why":"Another sender may have started moments earlier, with its signal still travelling towards the camera."}},{"prompt":"In a lab demo, a PC listens to a shared Ethernet cable before sending its first bit. Which part of CSMA/CD is this?","format":"choice","options":["Collision detection","Multiple access","Carrier sense"],"key":2,"answer":"Carrier sense","unit":"","hint":"Has the PC started transmitting yet?","explanation":"Carrier sense checks whether the cable is busy. Collision detection checks for overlapping signals while the PC is sending.","tips":["Collision detection takes place while a PC is transmitting. This PC is still listening before sending its first bit.","Multiple access means several stations may use one medium. The question asks about a specific check before transmission.",null],"check":{"prompt":"A sensor is already sending on shared Ethernet. Which part of CSMA/CD checks whether another signal overlaps its transmission?","options":["Collision detection","Carrier sense"],"key":0,"why":"The sensor has started sending, so it is checking for a collision during transmission."}},{"prompt":"Four lab PCs share a half-duplex Ethernet bus. A is sending to B. Why must C wait before sending to D?","format":"choice","options":["Both pairs use the same cable.","D must forward A's frame first.","B must approve every new sender."],"key":0,"answer":"Both pairs use the same cable.","unit":"","hint":"Trace how far A's signal travels on a bus.","explanation":"A's signal travels along the whole bus. Choosing a different destination does not give C a separate channel.","tips":[null,"A shared bus carries A's signal past all stations. D has no forwarding job to finish before it can receive from C.","B is the receiver of A's frame. It has no role in granting other stations permission to use the bus."],"check":{"prompt":"Two pairs of machines use one half-duplex Ethernet bus. If one pair is already transmitting, can the other pair safely start sending?","options":["No, both pairs share the medium","Yes, the receivers are different"],"key":0,"why":"An active transmission occupies the shared bus regardless of which device will read the frame."}}]},{"name":"Collision risk","items":[{"prompt":"Two PCs at opposite ends of a shared Ethernet bus both sense silence, then their frames collide. How is this possible?","format":"choice","options":["Each starts sending before the other’s signal arrives.","Both frames must have the same destination address.","Both PCs must have chosen the same source address."],"key":0,"answer":"Each starts sending before the other’s signal arrives.","unit":"","hint":"A signal takes time to travel from one end of the bus to the other.","explanation":"Both PCs can start during the propagation delay. Their signals then overlap on the same medium. The addresses in the frames do not cause that overlap.","tips":[null,"Frames for different receivers can still overlap. The signal travels on the same cable regardless of its address.","Distinct senders normally have different MAC addresses. The signals can still overlap if the senders start close together."],"check":{"prompt":"On a shared cable, a signal takes 3 microseconds to reach the far end. Can a station there hear it 1 microsecond after it starts?","options":["No, the signal is still travelling","Yes, the whole cable becomes busy instantly"],"key":0,"why":"The far station hears the signal only after 3 microseconds, leaving a short window when it may also begin sending."}},{"prompt":"A PC now has a dedicated full-duplex Ethernet link to a switch. Why can it send while the switch sends back, without CSMA/CD?","format":"choice","options":["The PC waits for a token before receiving data.","The link carries traffic in both directions at once.","The switch gives the PC a longer backoff time."],"key":1,"answer":"The link carries traffic in both directions at once.","unit":"","hint":"Compare how the two directions use a full-duplex link and a shared bus.","explanation":"The two ends can transmit simultaneously without competing for one shared channel. This removes the collision condition that CSMA/CD deals with.","tips":["A token would control whose turn it is to send. This dedicated full-duplex link lets both ends send at once.",null,"Backoff is a response to a collision. The two directions on this link can operate independently."],"check":{"prompt":"A server sends a backup to a switch while receiving a request over the same dedicated Ethernet link. Which mode allows this?","options":["Full duplex","Half duplex"],"key":0,"why":"Full duplex permits sending and receiving at the same time, while half duplex allows one direction at a time."}},{"prompt":"In a shared Ethernet simulation, A sends from 0 to 10 µs. Its signal takes 4 µs to reach B. When could B still sense an idle bus and risk a collision?","format":"choice","options":["At 6 µs","At 8 µs","At 2 µs"],"key":2,"answer":"At 2 µs","unit":"","hint":"Work out when the first bit reaches B.","explanation":"At 2 µs, A is sending but its signal has yet to reach B. At 6 µs and 8 µs B can already sense A's transmission.","tips":["The first bit reaches B at 4 µs. By 6 µs, B has already been receiving the signal for 2 µs.","At 8 µs the first bit has reached B and the last bit has yet to arrive, so B hears a busy bus.",null],"check":{"prompt":"A station starts sending at 5 microseconds. Its signal takes 2 microseconds to reach the far station. When does the far station first hear it?","options":["At 3 microseconds","At 7 microseconds"],"key":1,"why":"The signal travels for 2 microseconds after transmission starts, so the arrival time is 5 + 2 = 7 microseconds."}},{"prompt":"Two lab PCs send frames to one printer at the same time. Each device has its own full-duplex link to a switch. What can the switch do?","format":"choice","options":["Queue one frame while sending the other.","Send both frames down the same link at once.","Ask both PCs to back off after a collision."],"key":0,"answer":"Queue one frame while sending the other.","unit":"","hint":"Where do the frames first need the same outgoing link?","explanation":"The frames arrive on separate links without colliding. The switch can hold one frame until the printer link is free.","tips":[null,"The printer link carries one outgoing frame at a time. Full duplex adds a simultaneous return direction.","The two incoming frames used separate links. A busy outgoing link can cause a queue without any collision."],"check":{"prompt":"Three cameras each send one frame to a recorder through a switch. One frame is going out. What can the switch do with spare buffer space?","options":["Send all three at once on the same output","Queue the two waiting frames"],"key":1,"why":"The recorder's link sends one frame at a time, so the switch can use its spare buffer space for the other two."}}]},{"name":"Collision recovery","items":[{"prompt":"A station detects a collision while sending a frame on shared half-duplex Ethernet. What should it do before waiting to retry?","format":"choice","options":["Finish the whole frame and request a receipt","Stop sending frame data and send a jam signal","Switch the destination and resend immediately"],"key":1,"answer":"Stop sending frame data and send a jam signal","unit":"","hint":"Other stations also need to recognise the failed transmission.","explanation":"A jam signal makes the collision detectable across the segment. The station abandons the damaged frame, backs off, then senses the medium again before retrying.","tips":["Once signals collide the frame is damaged. Completing that transmission cannot make the frame valid.",null,"The recipient is unchanged. An immediate retry could overlap the other station's retry on the same cable."],"check":{"prompt":"On shared Ethernet, a sender detects a collision and emits a jam signal. What is the purpose of this signal?","options":["Make the collision detectable across the segment","Reserve the next turn for the sender"],"key":0,"why":"The jam signal lasts long enough for other stations on the segment to detect that a collision occurred."}},{"prompt":"After a collision, two stations always wait exactly the same time and collide again. What change reduces the chance of this repeating?","format":"choice","options":["Let each station choose a random backoff time.","Ask both stations to retry as soon as the jam ends.","Give both stations the same longer delay."],"key":0,"answer":"Let each station choose a random backoff time.","unit":"","hint":"The problem is the two retries starting together, even after a long wait.","explanation":"Independent random delays make it less likely that both retries start together. After backing off, each station checks that the medium is free before sending.","tips":[null,"Both stations hear the jam end at nearly the same time, so immediate retries could overlap again.","Adding the same delay to both attempts keeps them together. The timing needs to differ between stations."],"check":{"prompt":"Two stations collide and choose delays of 1 and 3 time slots. If the cable stays free, which station can retry first?","options":["Both must wait for 3 slots","The station that chose 1 slot"],"key":1,"why":"Each station counts its own delay, so the first can check the cable and retry before the second delay ends."}},{"prompt":"Two lab PCs choose random delays after a collision on shared Ethernet. Could their next attempts collide too?","format":"choice","options":["Yes, both could pick the same delay.","No, their MAC addresses decide the order.","No, each PC gets a unique time slot."],"key":0,"answer":"Yes, both could pick the same delay.","unit":"","hint":"Think of two people rolling separate dice.","explanation":"The PCs choose independently, so their delays can match. Random backoff reduces the chance of another collision without ruling it out.","tips":[null,"MAC addresses identify devices. They do not allocate retry turns after a collision.","Each PC chooses its delay independently. No central device reserves a different slot for each PC."],"check":{"prompt":"Two senders independently choose a retry delay of either 0 or 1 time slot. Which pair of delays could make them retry together?","options":["0 slots and 1 slot","1 slot and 1 slot"],"key":1,"why":"Matching delays can end together, so both senders may start again before either detects the other."}},{"prompt":"A lab PC's backoff timer ends after an Ethernet collision. Another PC is now sending on the shared cable. What should the first PC do?","format":"choice","options":["Send a jam signal to claim its turn.","Retry immediately because its timer ended.","Wait for an idle cable and the required gap."],"key":2,"answer":"Wait for an idle cable and the required gap.","unit":"","hint":"Does a retry give the PC priority over a frame already in progress?","explanation":"The timer tells the PC when it can try again. It must still sense the cable and let the current transmission finish before the gap begins.","tips":["A jam signal announces an actual collision. Using it here would disrupt the PC already sending a valid frame.","The timer ends the PC's own delay. It gives the PC no right to interrupt a transmission already on the cable.",null],"check":{"prompt":"A station has finished its random wait on shared Ethernet. What must it do before retrying?","options":["Check that the medium is idle for the required gap","Assume the random wait reserved a slot"],"key":0,"why":"Other stations may start while it waits, so the sender must listen again before retrying."}}]}],"cards":[{"front":"In shared half-duplex Ethernet, what does the carrier-sense step of CSMA/CD do?","back":"A station listens for another transmission. If the medium is busy, it waits. It can transmit once the medium is idle and the required gap has elapsed."},{"front":"On a shared Ethernet cable, two stations both sense an idle line and transmit. Why can a collision still occur?","back":"Propagation takes time. One station may start before the other station’s signal reaches it, so the signals can overlap on the shared cable."},{"front":"In shared half-duplex Ethernet, trace the actions of a station from detecting a collision to retrying the frame.","back":"Stop sending the frame and send a jam signal. Wait for a random backoff period, sense the medium again and retry when idle. Random delays reduce repeated collisions."},{"front":"Two devices use a dedicated full-duplex Ethernet link. Should they still run CSMA/CD on this link?","back":"No. Full duplex lets both devices send and receive simultaneously, so they do not compete for one shared transmission channel."}]},{"name":"IP addresses and subnets","skills":[{"name":"IP address formats","items":[{"prompt":"A camera’s setup screen asks for an IPv4 address in dotted decimal. Which entry has the correct format?","format":"choice","options":["192.168.12.6","192.168.12.256","192.168.12.6.1"],"key":0,"answer":"192.168.12.6","unit":"","hint":"Check both the number of groups and the range of an eight-bit unsigned value.","explanation":"IPv4 has four eight-bit groups, each written as a decimal number from 0 to 255. 256 is too large, and five groups would exceed 32 bits.","tips":[null,"256 needs nine bits. A single IPv4 group has only eight, so its largest possible value is 255.","Count the groups between dots. The extra .1 would give this IPv4 address a fifth group."],"check":{"prompt":"A scanner accepts IPv4 addresses in dotted decimal. Which entry passes the format check?","options":["10.255.0.3","10.25.500.3"],"key":0,"why":"All four groups in 10.255.0.3 fit in eight bits each, whereas 500 exceeds the limit of 255."}},{"prompt":"A sensor’s address is 2001:0db8:0000:0000:0000:0000:0000:00af. How many bits does this full IPv6 address represent?","format":"choice","options":["128 bits","32 bits","64 bits"],"key":0,"answer":"128 bits","unit":"","hint":"Each hexadecimal digit represents four bits. Ignore the separators.","explanation":"There are eight groups of four hexadecimal digits. Each group holds 16 bits, giving 8 × 16 = 128 bits. IPv4 uses 32 bits.","tips":[null,"32 bits would hold the hexadecimal digits in just the first two groups, 2001 and 0db8.","64 bits cover four of these groups. The groups written as 0000 take up space too."],"check":{"prompt":"A log keeps only the first three groups of a full IPv6 address. Each group has four hex digits. How many bits does the log keep?","options":["12 bits","48 bits"],"key":1,"why":"The three groups contain 12 hexadecimal digits worth four bits each, giving 12 × 4 = 48 bits."}},{"prompt":"A school router stores each IPv4 address as raw bits. How many bytes does one address occupy without any extra data?","format":"choice","options":["32 bytes","4 bytes","8 bytes"],"key":1,"answer":"4 bytes","unit":"","hint":"Count the bits in an IPv4 address, then convert to bytes.","explanation":"IPv4 uses 32 bits. Each byte holds 8 bits, so 32 ÷ 8 gives 4 bytes.","tips":["32 counts individual bits. To count bytes, group those bits into sets of eight.",null,"Eight bytes would hold 64 bits, enough for a pair of IPv4 addresses. The router stores just one here."],"check":{"prompt":"A packet contains a source IPv4 address and a destination IPv4 address. How many bytes do the two addresses occupy together?","options":["8 bytes","64 bytes"],"key":0,"why":"The two 32-bit addresses together take up 64 bits, which fit in 64 ÷ 8 = 8 bytes."}},{"prompt":"A lab tool displays an IPv6 address in full, with all leading zeros. Which entry could be its final group?","format":"choice","options":["000af","00ag","00af"],"key":2,"answer":"00af","unit":"","hint":"Check the number of digits and the letters allowed in hexadecimal.","explanation":"Each full group has four hexadecimal digits. The letters run from a to f, so g is invalid. The five-digit entry is too long.","tips":["The two letters are valid, but the extra leading zero makes this a five-digit group.","The length is right. The letter g comes after f, the last letter available as a hexadecimal digit.",null],"check":{"prompt":"A log must write the IPv6 group b9 in full, keeping the same value. Which entry should it store?","options":["b900","00b9"],"key":1,"why":"Leading zeros keep the value of b9, while zeros on the right shift the digits to higher places."}}]},{"name":"Public and private IPs","items":[{"prompt":"Two unrelated homes each have a laptop at 192.168.1.8. Why can both laptops use that address at the same time?","format":"choice","options":["Network cards automatically give all laptops the same IP address.","Private IPv4 addresses can be reused on separate home networks.","Public IPv4 addresses need only be unique inside each home."],"key":1,"answer":"Private IPv4 addresses can be reused on separate home networks.","unit":"","hint":"Consider the boundary within which the address must identify one host.","explanation":"192.168.1.8 belongs to a private range. Each home can use it independently. For Internet access, each router can translate local addresses to a public address.","tips":["If every network card gave out the same address, even two laptops in one home would clash.",null,"Public routing has to distinguish destinations across homes. The repeated address here belongs to a private range."],"check":{"prompt":"Two shops each use 10.0.0.5 for a till on separate private LANs. They move both tills onto a single subnet. What must change?","options":["One till needs an unused address on that subnet.","Both tills can keep 10.0.0.5."],"key":0,"why":"Once the tills share a subnet, they need distinct host addresses so the network can tell them apart."}},{"prompt":"A school manually fixes its printer at 10.0.0.15 and excludes it from the address pool. The printer keeps this address after every restart. How is it classified?","format":"choice","options":["Private and dynamic","Private and static","Public and static"],"key":1,"answer":"Private and static","unit":"","hint":"Judge where the address can be routed and how the school assigns it separately.","explanation":"10.0.0.15 is in a private IPv4 range. The fixed manual assignment makes it static. A dynamic address is allocated from a pool and may change.","tips":["The printer is excluded from the pool. Its address was fixed by hand, so renewing a lease cannot change it.",null,"Manual setup tells you how the address was assigned. The 10 at the start places this one in a private range."],"check":{"prompt":"A guest tablet gets a private address from a pool. The address may change each time it joins. How is it classified?","options":["Private and dynamic","Private and static"],"key":0,"why":"The tablet uses a private address that can change when it rejoins, so its assignment is dynamic."}},{"prompt":"The school's Internet provider gives its router a globally routable IPv4 address from a pool. It can change on renewal. How is it classified?","format":"choice","options":["Public and dynamic","Private and dynamic","Public and static"],"key":0,"answer":"Public and dynamic","unit":"","hint":"Consider where the address works and how the provider assigns it.","explanation":"Global routing makes the address public. An address leased from a pool that can change on renewal is dynamic.","tips":[null,"The pool explains how the address is assigned. A private address would not be routed across the public Internet.","The router could get a different address when the lease renews. A static assignment would keep the same address."],"check":{"prompt":"An Internet provider reserves one globally routable IPv4 address for a shop and guarantees it will stay fixed. Which pair fits?","options":["Public and dynamic","Public and static"],"key":1,"why":"The address is public because it can be routed globally and static because it stays fixed."}},{"prompt":"The science club lists its weather server at 10.6.0.4. Why can't visitors reach the server directly at that address over the public Internet?","format":"choice","options":["The address must be assigned manually.","The address needs a matching domain name.","The address is in a private IPv4 range."],"key":2,"answer":"The address is in a private IPv4 range.","unit":"","hint":"Would changing the way the server gets its address change where it can be routed?","explanation":"10.6.0.4 is private. Public Internet routers have no route to the school's server using that address, even if a name points to it.","tips":["Typing the same address into the server by hand leaves it in the same private range.","A name could point to 10.6.0.4. Visitors would still need a route to that private network.",null],"check":{"prompt":"Two PCs on the same LAN can reach a server at 10.4.0.2. An external visitor receives only that private IP address. Who can use it directly?","options":["The two PCs and the visitor over the public Internet","The two PCs on the LAN"],"key":1,"why":"The LAN has a local route to that private address, but public Internet routers cannot use it to reach the server."}}]},{"name":"Subnet boundaries","items":[{"prompt":"A PC uses 192.168.8.42 with mask 255.255.255.0. Which printer is on the same subnet?","format":"choice","options":["192.168.7.42","192.168.8.73","192.168.9.42"],"key":1,"answer":"192.168.8.73","unit":"","hint":"A mask byte of 255 keeps all eight bits of the corresponding address byte.","explanation":"The first three bytes form the network part. The PC and 192.168.8.73 both belong to 192.168.8.0. Matching the last byte alone does not put devices on one subnet.","tips":["The final 42 matches the PC’s host ID. The 7 in the third group puts this printer on a different network.",null,"The mask includes the third group in the network ID. Changing 8 to 9 crosses a subnet boundary even though 42 stays the same."],"check":{"prompt":"A kiosk uses 10.1.4.16 with mask 255.255.255.0. Which screen can it reach on its own subnet?","options":["10.1.4.88","10.1.5.16"],"key":0,"why":"The three groups marked 255 must match the kiosk’s 10.1.4, leaving only the last group for a different host ID."}},{"prompt":"A classroom uses 10.0.3.0 with mask 255.255.255.128. Which address can a workstation use on that subnet?","format":"choice","options":["10.0.3.127","10.0.3.128","10.0.3.126"],"key":2,"answer":"10.0.3.126","unit":"","hint":"The last mask byte splits the range into two equal blocks. Check each block’s endpoints.","explanation":"The first block runs from 0 to 127. The network address ends in 0 and the broadcast address ends in 127. Hosts use 1 to 126. The next subnet starts at 128.","tips":["The first block ends at .127. That last address is reserved for broadcasts to all hosts in the subnet.",".128 starts the next block. It identifies the next network, so it cannot be a host on this one.",null],"check":{"prompt":"A subnet runs from 10.0.3.128 to 10.0.3.255. Its first and last addresses are reserved. Which is the lowest address for a laptop?","options":["10.0.3.128","10.0.3.129"],"key":1,"why":"Moving one address above the reserved network address .128 gives the first host, .129."}},{"prompt":"A library PC uses 10.12.7.45 with mask 255.255.0.0. Which two groups form its host ID?","format":"choice","options":["10.12","12.7","7.45"],"key":2,"answer":"7.45","unit":"","hint":"Which positions does the mask leave free to vary between hosts?","explanation":"The first two groups give the network prefix. The two zero groups in the mask leave 7.45 as the host ID.","tips":["The two 255 groups in the mask select 10.12 as the network ID. The host ID comes from the other end of the address.","This pair straddles the boundary. The 12 is under a 255 in the mask, while the 7 is under a zero.",null],"check":{"prompt":"A robot has address 10.20.30.40 and mask 255.255.255.0. Which part identifies the host within this subnet?","options":["30.40","40"],"key":1,"why":"Only the last group falls under a zero in the mask, so 40 identifies the robot within its subnet."}},{"prompt":"Two lab printers have the same IPv4 address on one subnet. Which change fixes the clash and keeps both printers on that subnet?","format":"choice","options":["Give one printer an unused host ID.","Give one printer a different network ID.","Give both printers the same new host ID."],"key":0,"answer":"Give one printer an unused host ID.","unit":"","hint":"Which part of the address must the printers still have in common?","explanation":"The printers must share a network prefix. A different unused host ID gives each printer a unique address on that subnet.","tips":[null,"Changing the network ID would move one printer to a different subnet, breaking the requirement to keep them together.","If both printers receive the same new host ID, their full addresses will still match."],"check":{"prompt":"Two cameras share a subnet with mask 255.255.255.0. One uses 10.4.2.8. Both options are unused. Which address fits the second camera?","options":["10.4.2.9","10.4.3.8"],"key":0,"why":"The address ending in .9 keeps the same 10.4.2 network prefix and gives the second camera its own host ID."}}]}],"cards":[{"front":"How many bits are in an IPv4 address and an IPv6 address? Why does this matter?","back":"IPv4 uses 32 bits and IPv6 uses 128 bits. Each extra bit doubles the number of combinations, so the theoretical address space grows from 2³² to 2¹²⁸."},{"front":"A home router gives a phone 192.168.4.23. Is this address public? What can the router do when the phone accesses an IPv4 website?","back":"No. It is a private address. Network address translation (NAT) can replace the outgoing source address with a public one and track the mapping to route replies back to the phone."},{"front":"A subnet contains 192.168.6.64 to 192.168.6.127. Which device shares it with 192.168.6.70, the one ending in .120 or .130?","back":"The device ending in .120. Both 70 and 120 are inside the block. The next block starts at 128."},{"front":"A subnet runs from 10.2.1.64 to 10.2.1.95. The first address identifies the network and the last is reserved for broadcast. Which addresses can hosts use?","back":"10.2.1.65 to 10.2.1.94. Leave the network and broadcast addresses out of the host range."}]},{"name":"Cloud computing","skills":[{"name":"Who shares the cloud","items":[{"prompt":"A hospital rents a cloud environment for its exclusive use. A supplier runs it off site. Which fact makes this a private cloud?","format":"choice","options":["A supplier maintains the physical servers.","Only this hospital can use the environment.","The servers are outside the hospital grounds."],"key":1,"answer":"Only this hospital can use the environment.","unit":"","hint":"Focus on who can use the cloud resources, independently of where they are housed.","explanation":"A private cloud is reserved for one organisation. A supplier can manage it at an external site while keeping those resources exclusive to the hospital.","tips":["A supplier can maintain servers for a shared service too. The key detail is which organisations may use this environment.",null,"Both shared and exclusive cloud services can run off site. Distance from the hospital cannot tell you which model it uses."],"check":{"prompt":"A supplier runs a cloud solely for a museum. The museum moves it to a rented building and keeps exclusive use. Which model applies now?","options":["Public cloud","Private cloud"],"key":1,"why":"The move changes the server location while keeping the cloud exclusively for the museum."}},{"prompt":"Anyone can subscribe to a shared cloud service. A student stores a film there and keeps it visible only to her account. Which statement is correct?","format":"choice","options":["It is a public cloud so anyone can view the film.","It is a public cloud with restricted access to the film.","It is a private cloud because the film needs a login."],"key":1,"answer":"It is a public cloud with restricted access to the film.","unit":"","hint":"Separate who can subscribe to the service from who can open a particular file.","explanation":"The service is offered to the public. File permissions can still restrict an individual film to its owner. A login alone does not create a private cloud.","tips":["Anyone can subscribe to the service. Opening this particular film still requires access granted by the owner.",null,"Logging in protects the student’s files. Other subscribers can still rent space on the same cloud service."],"check":{"prompt":"Anyone can rent space on a photo service. A family shares one album only with invited relatives. Which description fits?","options":["Private cloud reserved for the family","Public cloud with a restricted album"],"key":1,"why":"Anyone can subscribe to the service even though only invited relatives may open the album."}},{"prompt":"Anyone can read the school's open day website. Its cloud environment is reserved for the school alone. Which cloud model is this?","format":"choice","options":["Private cloud","Public cloud","Hybrid cloud"],"key":0,"answer":"Private cloud","unit":"","hint":"Who can use the cloud to host their own applications?","explanation":"The cloud is private because the school has exclusive use of it. Visitors can read pages without becoming customers of the cloud service.","tips":[null,"Reading the open day pages gives visitors access to the published content. It does not let them rent the school’s cloud.","A public website can run in a single cloud. A hybrid setup would combine distinct cloud environments."],"check":{"prompt":"Only one newspaper can use a cloud platform. Its articles are free for anyone to read. What determines whether the cloud is private?","options":["Who can use the cloud platform","Who can read the articles"],"key":0,"why":"The platform stays private because the newspaper keeps exclusive use of it even when anyone can read the articles."}},{"prompt":"The yearbook team uses a public cloud drive. Everyone on the team should read a draft, but only the editor should change it. What should they adjust?","format":"choice","options":["The location of the cloud servers","The number of customers on the service","The draft's access permissions"],"key":2,"answer":"The draft's access permissions","unit":"","hint":"Think about whether the restriction applies to the service or to one document.","explanation":"The team can give the editor permission to edit and everyone else read-only access. The drive can still be a public cloud service.","tips":["Moving the servers changes where the draft is stored. The same people would still be allowed to edit it.","Changing the customer count cannot separate the editor’s rights from the rest of the team’s rights.",null],"check":{"prompt":"A coach shares a schedule with players. Players must see updates but must never change the schedule. What access should they get?","options":["Read only","Read and write"],"key":0,"why":"Read access lets players see updates, while write access would also let them change the schedule."}}]},{"name":"Scaling and costs","items":[{"prompt":"A ticket site needs ten times its usual capacity for a two-hour sale. How could cloud computing reduce the cost of handling that peak?","format":"choice","options":["Keep enough rented servers for the peak running all year.","Rent extra capacity for the sale and release it afterwards.","Copy the ticket database to more disks after the sale."],"key":1,"answer":"Rent extra capacity for the sale and release it afterwards.","unit":"","hint":"Compare the length of the peak with the time extra servers would sit idle.","explanation":"The site can add resources on demand, then stop paying for the extra compute time after the rush. Permanent peak capacity would be idle for much of the year.","tips":["Renting for the peak all year leaves the site paying for idle machines during quieter periods.",null,"Making copies afterwards cannot help process the burst of bookings during the sale."],"check":{"prompt":"A cloud game needs six servers on finals day and just two afterwards. Billing is per running server per hour. What saves money after the final?","options":["Release four servers","Leave all six running"],"key":0,"why":"Releasing the four idle servers stops their hourly charges while the two remaining servers handle normal demand."}},{"prompt":"A design club rents four cloud machines for two hours at $1 per machine per hour. It pays one $3 download fee. What is the bill?","format":"choice","options":["$11","$20","$8"],"key":0,"answer":"$11","unit":"","hint":"Find the total machine-hours first. Check how many times the download fee applies.","explanation":"Four machines for two hours use eight machine-hours, costing $8. Add the single $3 fee once to get $11.","tips":[null,"Adding $3 to each machine’s cost charges the download four times. The club pays for one download in total.","$8 covers the machine time alone. The club also pays the single download fee."],"check":{"prompt":"A club runs two cloud machines for three hours at $1 per machine per hour. It pays one $2 export fee in total. How much does it pay?","options":["$8","$10"],"key":0,"why":"The two machines cost 2 × 3 × $1 = $6, plus one $2 export fee for a total of $8."}},{"prompt":"The art club's cloud plan costs $4 a month for 10 GB, plus $1 per extra GB. It stores 13 GB all month. What is the bill?","format":"choice","options":["$3","$7","$17"],"key":1,"answer":"$7","unit":"","hint":"Which part of the storage is already covered by the monthly fee?","explanation":"Only 3 GB exceed the allowance. That adds $3 to the $4 monthly fee, giving $7.","tips":["$3 covers only the storage above the allowance. The monthly subscription still has to be paid.",null,"Charging $1 for all 13 GB bills the first 10 GB twice. The monthly fee already covers those 10 GB."],"check":{"prompt":"A plan costs $5 a month including 8 GB. Extra storage costs $2 per GB per month. A band stores 9 GB all month. What is the bill?","options":["$23","$7"],"key":1,"why":"Only 1 GB exceeds the allowance, so the bill is $5 for the subscription plus $2 for that gigabyte."}},{"prompt":"The animation club renders frames independently in the cloud. Its CPUs are all busy and disk space is plentiful. Which upgrade would help?","format":"choice","options":["More storage space","More user accounts","More processing cores"],"key":2,"answer":"More processing cores","unit":"","hint":"What would let the club work on more frames at the same time?","explanation":"Extra cores can render different frames in parallel. Extra disk space or accounts would leave the same processors doing all the work.","tips":["The club already has room for the frames. More storage leaves every processor just as busy.","Extra logins let more people use the service. They add no processing power to render the waiting frames.",null],"check":{"prompt":"A studio needs to save more recordings. Its cloud drive is full and its processors sit idle. Which upgrade solves the immediate problem?","options":["More processing cores","More storage space"],"key":1,"why":"The recordings need space on the drive, while the idle processors show that processing capacity is already available."}}]},{"name":"Availability and recovery","items":[{"prompt":"A remote field team loses Internet access for hours each day. It must read its cloud maps throughout the day. Which change best meets this need?","format":"choice","options":["Download the current maps for offline use before leaving.","Pay for a larger storage allowance on the same cloud drive.","Keep a second copy on another Internet-only cloud drive."],"key":0,"answer":"Download the current maps for offline use before leaving.","unit":"","hint":"Trace the route to each copy while the team has no connection.","explanation":"An offline copy stays available on the team’s device. Extra remote capacity or a different remote provider still requires a working link.","tips":[null,"A larger allowance holds more maps on the server. The team still has to reach that server from the field.","Both drives depend on the team’s Internet connection. A single loss of coverage cuts access to both copies."],"check":{"prompt":"A coach wants to read a cloud timetable on a flight with no Internet. Which action before boarding will help?","options":["Bookmark the timetable’s web address.","Save a copy on the phone for offline reading."],"key":1,"why":"The local copy contains the timetable itself, while the bookmark stores a web address that still needs a connection."}},{"prompt":"A student overwrites a project with a blank file. The cloud app syncs the new file to all devices. Which feature could restore yesterday’s work?","format":"choice","options":["More space for copies of the current file","More frequent syncing of the current file","Version history with earlier file contents"],"key":2,"answer":"Version history with earlier file contents","unit":"","hint":"What must have been saved before the overwrite took place?","explanation":"Version history keeps previous contents. Syncing or copying the latest version spreads the blank file unless an earlier version is retained separately.","tips":["More copies of the blank file all contain the same empty project. The missing work is in an older version.","Faster syncing spreads the overwrite sooner. It does nothing to preserve the contents from yesterday.",null],"check":{"prompt":"An editor deletes a paragraph and the change syncs everywhere. The drive retains earlier file versions. Where can the editor find the paragraph?","options":["An earlier version saved before the deletion","A new copy made from the synced file"],"key":0,"why":"The earlier version preserves the text as it was, while copying the current file would copy the deletion too."}},{"prompt":"The school timetable runs on two cloud servers in one building. Which change could keep it online if the whole building loses power?","format":"choice","options":["Add a third server in the same building.","Serve a current copy from a second site.","Install larger disks in both servers."],"key":1,"answer":"Serve a current copy from a second site.","unit":"","hint":"Which resources would still have power during the outage?","explanation":"A second site can keep serving the timetable while the first is offline. Every server in the original building shares the same risk.","tips":["The same power failure would stop the third server too. It shares the building’s power supply.",null,"Larger disks hold more data. Neither machine could serve that data without power."],"check":{"prompt":"A flood cuts power to one server room. Which arrangement can keep the site online during the flood?","options":["Keep a spare server in the flooded room.","Serve a current copy from an unaffected building."],"key":1,"why":"The spare in the same room would lose power too, while the separate building can still serve visitors."}},{"prompt":"The school backs up its cloud drive daily at 18:00. A poster is lost at noon on Tuesday. Which edit could the latest backup contain?","format":"choice","options":["Monday at 18:30","Monday at 17:30","Tuesday at 09:30"],"key":1,"answer":"Monday at 17:30","unit":"","hint":"Find the last backup completed before the loss.","explanation":"Monday at 18:00 was the last backup. It could include the 17:30 edit. The other edits came after it and before Tuesday's backup.","tips":["The Monday backup had already run half an hour before this edit. The next backup is after the loss.",null,"Tuesday’s edit is still waiting for the evening backup when the file is lost at noon."],"check":{"prompt":"A cloud drive is backed up daily at 16:00. A track is deleted on Friday at 14:00. Which edit could the last backup contain?","options":["Thursday at 15:00","Friday at 13:00"],"key":0,"why":"The last backup ran on Thursday at 16:00, after the Thursday edit and before the Friday edit."}}]}],"cards":[{"front":"What makes a cloud private? Must its servers be in the organisation's own building?","back":"A private cloud provides resources exclusively to one organisation. It can run on the organisation’s premises or be hosted off site by a third party."},{"front":"An animation studio needs 80 extra processors for two days each year. Why might a public cloud suit this workload?","back":"The studio can add processing power on demand, release it after rendering and pay only for use. Buying processors would leave them idle most of the year."},{"front":"A cloud job runs 2 instances for 3 hours at $1 per instance-hour. The transfer costs $2 in total. What is the total cost?","back":"$8. The 6 instance-hours cost $6. The single transfer charge adds $2."},{"front":"A file is synchronised to the cloud. Why can deleting the local copy still cause data loss? Suggest a recovery feature.","back":"Synchronisation can also copy the deletion to the cloud. Version history or a separate regular backup allows recovery of an earlier copy."}]},{"name":"The web and the Internet","skills":[{"name":"Internet services","items":[{"prompt":"A pupil reads email over the Internet using webmail in a browser, then a mail app using IMAP, a mail retrieval protocol. Which comparison is correct?","format":"choice","options":["Only the browser uses the Internet because the app uses IMAP.","Both use the Web because both can retrieve the same messages.","Both use the Internet, but only the browser uses the Web here."],"key":2,"answer":"Both use the Internet, but only the browser uses the Web here.","unit":"","hint":"Consider the service used to retrieve the messages, independently of their contents.","explanation":"The Internet carries both exchanges. The browser requests web resources over HTTP or HTTPS. The mail app uses the separate IMAP service directly.","tips":["IMAP tells the mail app how to retrieve messages. Its data can travel over the same Internet connection as the browser’s requests.","The messages can be identical even when the services differ. The mail app retrieves them directly instead of requesting a web page.",null],"check":{"prompt":"A journalist sends a file over the Internet with FTP, a file transfer protocol. The journalist then reads a web page. Which task uses the Web?","options":["Both tasks","Only reading the web page"],"key":1,"why":"The Internet carries both transfers, but only reading the page uses a web service."}},{"prompt":"A school’s link to the public Internet fails. Pupils can still open a web page hosted on the school LAN. Why?","format":"choice","options":["A browser can request a local page over HTTP within the LAN.","The local web server replaces the school’s Internet provider.","Every web page is copied to each laptop when it joins a LAN."],"key":0,"answer":"A browser can request a local page over HTTP within the LAN.","unit":"","hint":"Where do the browser and the server sit relative to the failed link?","explanation":"HTTP works across a local network too. The browser can contact the school’s server without sending traffic through the failed external link.","tips":[null,"The school server can supply its own pages. That does not restore the route to websites outside the school.","Joining a LAN gives the laptop a connection. The browser can request the page from the server when it is needed."],"check":{"prompt":"A ferry loses its only Internet link. Its LAN still works. A passenger on the LAN has no saved pages. Which menu can they open?","options":["A menu on the ferry’s local web server","A menu available only on a server ashore"],"key":0,"why":"Passengers can reach the onboard server over the LAN even when the link to shore fails."}},{"prompt":"The school website is down. The music club still sends a recording to a remote server over the Internet using FTP. Why can this work?","format":"choice","options":["FTP sends the file through a hidden web page.","FTP needs the website only for downloads.","FTP is a separate Internet service."],"key":2,"answer":"FTP is a separate Internet service.","unit":"","hint":"Which service is the music club actually contacting?","explanation":"FTP transfers files directly between a client and a file server. A working Internet connection can carry this traffic even when the website is down.","tips":["FTP connects to a file server directly. There is no need to request a web page in between.","FTP handles both uploads and downloads. Neither direction needs a separate website to serve the file.",null],"check":{"prompt":"A theatre’s website is offline. A separate mail server and its Internet link still work. Can a cast member send email directly using that server?","options":["No, every email must first pass through the website.","Yes, the mail service can still handle the message."],"key":1,"why":"The mail service can exchange messages over the working Internet link independently of the web server."}},{"prompt":"A browser in the sports hall shows a live scoreboard from an overseas web server. What role does the Internet play?","format":"choice","options":["It calculates the score shown on the page.","It carries packets between browser and server.","It chooses the page layout and text size."],"key":1,"answer":"It carries packets between browser and server.","unit":"","hint":"Separate the work of the network, browser and scoring application.","explanation":"The Internet provides a route for data. The scoring application supplies the scores and the browser displays them.","tips":["The scoring application works out the result. The network can carry a score without doing any arithmetic on it.",null,"The browser uses the page’s style rules and its own settings to lay out the text after the data arrives."],"check":{"prompt":"A browser receives a weather chart and draws it on screen. Which part of the process is the Internet responsible for?","options":["Moving the chart data between networks","Choosing the colours for the chart"],"key":0,"why":"The Internet carries data to the browser, while applications decide how the chart looks."}}]},{"name":"URLs and DNS","items":[{"prompt":"A browser opens https://club.example.org/music/list.html with no cached address. Which part does it ask DNS to resolve?","format":"choice","options":["club.example.org/music","/music/list.html","club.example.org"],"key":2,"answer":"club.example.org","unit":"","hint":"Separate the server’s host name from the location of a resource on that server.","explanation":"DNS resolves the host name club.example.org to an IP address. The browser sends /music/list.html as the path in its HTTP request over the secure connection.","tips":["The slash starts the path. Including /music asks DNS to resolve part of the resource name as well as the host.","This is the path sent to a web server. DNS first needs the host name to find that server’s address.",null],"check":{"prompt":"A browser opens https://news.example/sport/today.html. Which part identifies the resource requested from the server after DNS lookup?","options":["/sport/today.html","news.example"],"key":0,"why":"Once DNS resolves news.example, the path /sport/today.html tells the server which resource the browser wants."}},{"prompt":"A web server moves to a new IP address. Its DNS record is updated but some visitors still contact the old address. What can explain this?","format":"choice","options":["Their resolver still holds an unexpired copy of the old record.","The page’s file name fixes the server’s IP address.","A domain name must change whenever a server moves."],"key":0,"answer":"Their resolver still holds an unexpired copy of the old record.","unit":"","hint":"A resolver need not ask for a fresh address on every visit.","explanation":"A resolver can reuse a cached address until its time to live expires. Different resolvers may refresh at different times even though the domain name stays the same.","tips":[null,"A file name identifies a resource on the server. The same file name can be used after a move to a different address.","A domain can stay the same when its DNS record changes. Visitors may receive different answers while caches refresh."],"check":{"prompt":"A DNS resolver can reuse an old address until 14:10. The record changes at 14:05. What could happen at 14:07?","options":["The resolver must return the new address.","The resolver could still return the old address."],"key":1,"why":"At 14:07 the cached record still has three minutes left, so the resolver can reuse it."}},{"prompt":"A pupil follows a link from https://club.example/results to https://club.example/teams. Which part of the URL changes?","format":"choice","options":["The host name","The protocol","The path"],"key":2,"answer":"The path","unit":"","hint":"Compare the parts on either side of club.example.","explanation":"Both URLs use HTTPS and the same host. The paths /results and /teams request different resources on that host.","tips":["Both links name club.example. The change comes after the slash that ends the host name.","The https at the start stays the same. The text after club.example selects a different resource.",null],"check":{"prompt":"A link changes from https://red.example/map to https://blue.example/map. Which part changes?","options":["The path","The host name"],"key":1,"why":"The host changes from red.example to blue.example while the path stays /map."}},{"prompt":"DNS returns an IP address for the school library website. What does the browser use that address for?","format":"choice","options":["To find a book in the catalogue","To connect to the destination server","To check a reader's password"],"key":1,"answer":"To connect to the destination server","unit":"","hint":"What can a browser do before it has loaded the library page?","explanation":"The IP address gives the browser a network destination. The library application handles searches and sign-in.","tips":["The address locates the server that runs the catalogue. Finding a book requires a separate search within that catalogue.",null,"An IP address gives the browser a destination. Checking credentials is a job for the sign-in system."],"check":{"prompt":"DNS gives a browser the IP address of an online shop. What can the browser do with this result before the shopper signs in?","options":["Start a connection to the shop’s server","Identify the shopper’s account"],"key":0,"why":"The destination address locates the shop’s server and can be shared by many shoppers."}}]},{"name":"Bit streaming","items":[{"prompt":"A concert is streamed as it happens. The next day a pupil streams a recording of it at a chosen time. Which methods are used, in order?","format":"choice","options":["Real-time streaming for both viewings","On-demand streaming, then real-time streaming","Real-time streaming, then on-demand streaming"],"key":2,"answer":"Real-time streaming, then on-demand streaming","unit":"","hint":"Decide who controls the start time and whether the whole recording already exists.","explanation":"The first stream follows the live performance. The stored recording is available on demand, so the pupil can choose when to start watching it.","tips":["The pupil chooses when to start the stored recording. The second viewing is independent of the concert’s original timing.","The first stream runs alongside the concert. The recording available for a later start comes second.",null],"check":{"prompt":"A podcast listener picks an archived episode and starts it on the bus. Playback begins while the file is still arriving. Which method is this?","options":["On-demand streaming","Real-time streaming"],"key":0,"why":"The listener starts playback of a stored episode at a time they choose, which makes it on demand."}},{"prompt":"A video plays at a fixed 6 Mbit/s. The connection delivers a steady 4 Mbit/s. What happens during a long stream that starts with a small buffer?","format":"choice","options":["The buffer grows by 2 Mbit each second.","Playback stays smooth once the first frame arrives.","The buffer empties and playback pauses."],"key":2,"answer":"The buffer empties and playback pauses.","unit":"","hint":"Compare how much data the player uses each second with how much arrives.","explanation":"The player uses 2 Mbit more than it receives each second. The buffer covers the shortfall only briefly. A lower bit rate could allow continuous playback.","tips":["The player takes out 6 Mbit as 4 Mbit arrive each second. There are 2 Mbit fewer in the buffer after each second.","The first frame lets playback begin. The player still needs enough new data every second to keep going.",null],"check":{"prompt":"An audio stream receives 5 Mbit each second and uses 3 Mbit each second. The buffer has space. How does the amount buffered change in one second?","options":["It loses 2 Mbit.","It gains 2 Mbit."],"key":1,"why":"The player adds 5 Mbit and removes 3 Mbit, leaving 2 Mbit more in the buffer."}},{"prompt":"The school streams a match as it happens. Viewers see each goal a few seconds late. Why does this still count as real-time streaming?","format":"choice","options":["The stream follows the match as it unfolds.","The complete match is stored before it plays.","Every viewer starts at exactly the same time."],"key":0,"answer":"The stream follows the match as it unfolds.","unit":"","hint":"Think about the journey from the camera to a viewer's screen.","explanation":"A short delay can come from sending and buffering live video. The stream still follows the event even if some viewers join late.","tips":[null,"The final moments have not happened yet. A small buffer can hold a few seconds of footage without storing the complete match.","Viewers can join partway through. What matters is that the stream continues to follow the event."],"check":{"prompt":"A viewer joins a live parade stream ten minutes late and sees the parade as it passes the camera now. Which method is being used?","options":["On-demand streaming","Real-time streaming"],"key":1,"why":"The viewer sees the event in progress even though they missed the beginning."}},{"prompt":"The drama club's video player has 6 Mbit buffered. Playback uses 2 Mbit/s. If the connection drops, how long can playback continue?","format":"choice","options":["4 seconds","3 seconds","12 seconds"],"key":1,"answer":"3 seconds","unit":"","hint":"How much data leaves the buffer each second when nothing arrives?","explanation":"The player uses 2 Mbit every second. The 6 Mbit already buffered lasts 6 ÷ 2 = 3 seconds.","tips":["Subtracting 2 Mbit once leaves 4 Mbit after one second. That tells you how much data remains, while the question asks for time.",null,"Multiplication would make a faster player last longer. Each second of playback uses up another 2 Mbit from the fixed supply."],"check":{"prompt":"A music stream uses 3 Mbit/s. How much data must the player already have buffered to cover a two-second loss of connection?","options":["6 Mbit","1.5 Mbit"],"key":0,"why":"Each second needs 3 Mbit, so two seconds need 3 × 2 = 6 Mbit."}}]}],"cards":[{"front":"How is the World Wide Web related to the internet? Name a different internet service.","back":"The internet connects networks. The Web is a service that uses HTTP or HTTPS to access pages and other resources over it. Email is another internet service."},{"front":"A browser requests /notes/logic.html from learn.example.org over HTTPS. Which part goes to DNS and which goes in the HTTP request path?","back":"DNS resolves learn.example.org. The HTTP request carries the path /notes/logic.html so the server can locate the resource. HTTPS secures the connection."},{"front":"With no cached address or page, trace how a browser finds a web server and displays an HTTPS page.","back":"The browser uses DNS to find the IP address, establishes a secure connection and sends an HTTP request. It parses the returned HTML, fetches resources and renders the page."},{"front":"A web server changes IP address. Does the domain name have to change too? Explain why some visitors may still reach the old server.","back":"No. Update the DNS address record. Some resolvers may keep using a cached address until its time to live (TTL) expires."}]},{"name":"13 · Data representation","skills":[{"name":"User-defined data types","items":[{"prompt":"A lift has one state at a time, either Idle, Rising or Falling. Which type restricts a variable to exactly these three named values?","format":"choice","options":["A set of states","An enumerated type","A string of up to seven characters"],"key":1,"answer":"An enumerated type","unit":"","hint":"Can the type rule out a misspelling and also rule out choosing two states together?","explanation":"An enumeration lists every legal value. A set could contain several states at once, while a string could contain an invalid name.","tips":["A set could hold Rising and Falling together. The lift can only be in one state at a time.",null,"A length limit would still allow a misspelling such as Risng. The type must check which names are legal."],"check":{"prompt":"A match result must be one of Win, Draw or Loss. Which type would reject the invalid label Tie?","options":["A string of up to five letters","An enumeration"],"key":1,"why":"An enumeration allows only the three declared results. A five-letter limit would still allow Tie."}},{"prompt":"A race result must group a runner’s name, race number and finishing time under one variable. Which type lets each named field have its own type?","format":"choice","options":["An array of integers","A record","An enumeration"],"key":1,"answer":"A record","unit":"","hint":"Decide whether the parts all have the same type.","explanation":"A record can hold a string for the name, an integer for the number and a real for the time. Each field is accessed by name.","tips":["An integer element cannot directly hold the runner’s name or a time with a fractional part.",null,"An enumeration offers a choice among named values. A result must keep all three details together."],"check":{"prompt":"A parcel has a text tracking code and a real mass. Which variable can store both as named fields of different types?","options":["An array of real numbers","A record"],"key":1,"why":"Each field in a record can have its own type. The mass and tracking code can stay in their original forms."}},{"prompt":"A pass can open several rooms. Adding Room 4 twice must leave exactly one entry for it. Which type enforces this without a duplicate check?","format":"choice","options":["A set of room numbers","An array of room numbers","An enumeration of room names"],"key":0,"answer":"A set of room numbers","unit":"","hint":"The pass needs a collection where membership matters and repetition has no effect.","explanation":"A set stores each member once. An array can contain duplicates, while a single enumeration value identifies just one room.","tips":[null,"Two positions in an array can both hold 4. Adding another entry could give Room 4 two places.","A single enumeration value would pick just one room. The pass can grant access to several."],"check":{"prompt":"An empty set of colours receives Red, Blue and Red in that order. How many members does it have?","options":["2","3"],"key":0,"why":"The second Red is already a member, so the set contains just Red and Blue."}},{"prompt":"A linked list stores each task in memory. The Next field must store the address of another task record. Which type fits this field?","format":"choice","options":["A complete task record","A set of task names","A pointer to a task record"],"key":2,"answer":"A pointer to a task record","unit":"","hint":"What is the difference between storing a location and storing the contents of that location?","explanation":"A pointer holds a memory address. Following it gives access to the next record in its existing location.","tips":["A whole record would copy the task’s fields. Next needs a way to reach the existing task.","A collection of names tells you which tasks belong to a group. It gives no memory location for the next task.",null],"check":{"prompt":"P points to a record. Q receives the address stored in P. A field is changed through Q. What will P now show for that field?","options":["The changed value","The original value"],"key":0,"why":"Both pointers refer to the same record. Copying an address does not copy the record."}}]},{"name":"File organisation and access","items":[{"prompt":"A gate appends every ticket scan as it arrives. Ticket numbers are in no particular order. Which file organisation does this describe?","format":"choice","options":["Random using a hash of the ticket number","Serial","Sequential by ticket number"],"key":1,"answer":"Serial","unit":"","hint":"Which rule determines where the next record is written?","explanation":"Serial files keep arrival order. A sequential file organised by ticket number would keep the records in key order.","tips":["A hash would calculate a storage location from the ticket number. Here the next scan goes at the end.",null,"A key-ordered file would place ticket 10 before ticket 90 even if 90 arrived first. The gate always appends."],"check":{"prompt":"A log receives keys 8, 3 and 5. They are appended to an empty serial file. What is the stored order?","options":["8, 3, 5","3, 5, 8"],"key":0,"why":"Appending preserves arrival order. Sorting on the key would move 3 to the front."}},{"prompt":"A book file is stored in order of book ID. An index gives the exact address of each record. How should the system fetch one known book without a scan?","format":"choice","options":["Sequential access to a sequential file","Direct access to a sequential file","Sequential access to a serial file"],"key":1,"answer":"Direct access to a sequential file","unit":"","hint":"Identify the order on disk first. Then consider how the index changes the search.","explanation":"The file is sequential because it is in key order. The index lets the system jump directly to the required record.","tips":["The file order is right, but reading each record in turn would waste the exact address in the index.",null,"A serial file keeps arrival order. Here the IDs are sorted, and the index lets the system skip earlier books."],"check":{"prompt":"Payroll records are stored in employee ID order. A report reads every record from the first to the last. Which access method is used?","options":["Direct access","Sequential access"],"key":1,"why":"The report moves through records in order. Having a known key order does not mean the program jumps to a record."}},{"prompt":"A random file uses key MOD 10 as its home address. Key 27 is already stored. Which new key would cause a collision with 27?","format":"choice","options":["72","28","47"],"key":2,"answer":"47","unit":"","hint":"MOD gives the remainder. Compare the last digits of the keys.","explanation":"Both 27 and 47 leave remainder 7 when divided by 10. Two different keys therefore map to address 7.","tips":["Reversing digits changes the last digit. The remainder for 72 is 2, so it maps to a different slot.","The keys are close, but the address of 28 is 8. A collision requires the same address.",null],"check":{"prompt":"A file places each key at key MOD 5. Key 13 is already there. Which key has the same home address?","options":["18","14"],"key":0,"why":"Both 13 and 18 leave remainder 3 on division by 5. The remainder for 14 is 4."}},{"prompt":"Slots run from 0 to 5. If a slot is full, try the next and wrap from 5 to 0. Only 5 and 0 are full. A key hashes to 5. Where does it go?","format":"choice","options":["Slot 1","Slot 4","Slot 0"],"key":0,"answer":"Slot 1","unit":"","hint":"Start at the home slot and follow the given direction until you find a free slot.","explanation":"Slot 5 is full. The search wraps to 0, which is also full, so the first free location is 1.","tips":[null,"Slot 4 comes before 5. The search always moves forward, including at the end of the table.","Wrapping takes you to 0, but you still have to test whether that slot is free."],"check":{"prompt":"Slots 0 to 4 are searched forwards, wrapping to 0. A key starts at 3. Only 3 and 4 are full. Where is the key stored?","options":["Slot 2","Slot 0"],"key":1,"why":"Both 3 and 4 are occupied. Moving forward from 4 reaches the empty slot at 0."}}]},{"name":"Binary floating point","items":[{"prompt":"A floating-point value has binary mantissa 0.1100 and exponent 001, both in two’s complement. What is its denary value?","format":"choice","options":["0.375","1.5","0.75"],"key":1,"answer":"1.5","unit":"","hint":"The mantissa gives the fraction. The exponent tells you how many places to move the binary point.","explanation":"The mantissa is ½ + ¼ = 0.75. Exponent 001 means +1, so multiply by 2 to get 1.5.","tips":["That halves the mantissa. The exponent has a leading sign bit of 0 and represents a positive power.",null,"That is the value of the mantissa alone. Apply the power of two indicated by the exponent."],"check":{"prompt":"A floating-point number has mantissa 0.1010 in binary and exponent 111 in three-bit two’s complement. What is its denary value?","options":["1.25","0.3125"],"key":1,"why":"The mantissa is 0.625. The exponent is −1, so the value is half the mantissa."}},{"prompt":"In two’s complement, a value is 1.1010 × 2² with the binary point after the sign. Which form is normalised and keeps its value?","format":"choice","options":["1.0100 × 2³","1.0100 × 2¹","1.1010 × 2²"],"key":1,"answer":"1.0100 × 2¹","unit":"","hint":"A normalised negative mantissa begins with 10. Compensate for any shift by changing the exponent.","explanation":"Shifting left once gives 1.0100, doubling the mantissa. Decrease the exponent by one to preserve the value of −1.5.","tips":["The left shift already doubles the magnitude of the mantissa. Increasing the exponent would double it again.",null,"The value is unchanged, but the first two bits are both 1. A normalised negative mantissa starts with 10."],"check":{"prompt":"A positive binary mantissa changes from 0.0110 to 0.1100 during normalisation. Its old exponent was +3. Which new exponent preserves the value?","options":["+2","+4"],"key":0,"why":"The mantissa doubles. Reducing the exponent by one halves the scale factor to compensate."}},{"prompt":"A sensor keeps the same total number of floating-point bits. It moves two bits from the exponent to the mantissa. What changes for normalised values?","format":"choice","options":["Greater precision and a larger range","Lower precision and a larger range","Greater precision and a smaller range"],"key":2,"answer":"Greater precision and a smaller range","unit":"","hint":"Which field stores significant bits, and which field sets the scale?","explanation":"Extra mantissa bits distinguish more values at a given scale. Fewer exponent bits limit how far the number can be scaled.","tips":["The extra mantissa bits improve precision, but fewer bits remain to represent large exponents.","That describes moving bits in the opposite direction. There are now more places for the mantissa.",null],"check":{"prompt":"A fixed-width floating-point format gives one more bit to the exponent and one fewer to the mantissa. What happens to the gaps at a fixed exponent?","options":["They become narrower","They become wider"],"key":1,"why":"Losing the last mantissa bit removes intermediate values at that scale, doubling the gap."}},{"prompt":"A positive result needs exponent −9 after normalisation. The smallest allowed exponent is −8 and only normalised non-zero values are stored. What has occurred?","format":"choice","options":["Underflow","A rounding error in the mantissa only","Overflow"],"key":0,"answer":"Underflow","unit":"","hint":"Compare the required scale with the smallest available scale.","explanation":"The result is too close to zero for this format to represent. Overflow occurs at the opposite end of the magnitude range.","tips":[null,"Even a perfectly exact mantissa needs a scale factor that the available exponent bits can encode.","Overflow concerns a magnitude too large to hold. A very negative exponent makes a positive result tiny."],"check":{"prompt":"A format stores normalised numbers with exponents from −4 to +3. A negative result needs exponent +5. Which problem occurs?","options":["Overflow","Underflow"],"key":0,"why":"The magnitude needs a larger exponent than the format allows. The negative sign only sets the direction from zero."}}]}],"cards":[{"front":"Why use an enumeration for a traffic light colour instead of a string?","back":"The type can restrict a colour to a fixed list of names, such as Red, Amber and Green. An arbitrary string can include spelling errors."},{"front":"How do serial and sequential files differ if records arrive with keys 8, 2 and 5?","back":"A serial file keeps arrival order 8, 2, 5. A sequential file in ascending key order stores 2, 5, 8."},{"front":"How can you spot a normalised non-zero two’s complement mantissa with the binary point after the sign?","back":"Its first two bits differ. A positive mantissa starts 01 and a negative one starts 10. This avoids wasting bits on repeated sign digits."},{"front":"How does a class differ from a record when modelling a bank account?","back":"Both can group fields such as balance and account number. A class also defines methods such as deposit. An individual account is an object of that class."}]},{"name":"14 · Communication and Internet technologies","skills":[{"name":"Application protocols","items":[{"prompt":"A reader marks a message as read on a phone. The laptop should see the same flag and server folders. Which email protocol supports this directly?","format":"choice","options":["POP3","SMTP","IMAP"],"key":2,"answer":"IMAP","unit":"","hint":"The mailbox must keep the status of each message for more than one device.","explanation":"IMAP manages a mailbox on the server, including folders and read flags. POP3 mainly retrieves messages, and SMTP sends them.","tips":["POP3 can retrieve a copy, but leaving mail on the server does not synchronise folders and read flags.","SMTP delivers outgoing mail. The question concerns a change to a message already in the mailbox.",null],"check":{"prompt":"A mail app must move a message into a server folder so another device can see the move. Which protocol should the app use?","options":["POP3","IMAP"],"key":1,"why":"IMAP lets the app manage folders on the mail server. Downloading a message alone would not move it there."}},{"prompt":"A school mail server needs to transfer an outgoing message to another school’s mail server. Which application protocol handles this step?","format":"choice","options":["IMAP","SMTP","HTTP"],"key":1,"answer":"SMTP","unit":"","hint":"Distinguish passing a message between mail servers from reading it in a browser.","explanation":"SMTP transfers outgoing mail between servers. A recipient might later use IMAP to access the mailbox.","tips":["IMAP lets a reader manage mail already in a mailbox. This message is still travelling between mail servers.",null,"A browser can use HTTP to reach a webmail page. The question starts after the outgoing server has the message."],"check":{"prompt":"A phone uses IMAP to read messages. It now submits a reply directly to its outgoing mail server. Which protocol handles the submission?","options":["SMTP","IMAP"],"key":0,"why":"Sending the reply is a mail transfer task. Reading the original message used a different service."}},{"prompt":"A publisher uses a dedicated client to list remote directories and upload files. The server uses separate control and data connections. Which protocol fits?","format":"choice","options":["FTP","BitTorrent","HTTP"],"key":0,"answer":"FTP","unit":"","hint":"Find the protocol that sends file commands separately from the file contents.","explanation":"FTP uses a control connection for commands and a separate data connection for transfers. HTTP uses requests and responses for web resources.","tips":[null,"BitTorrent peers exchange file pieces. The client here issues directory commands to a particular server.","HTTP can upload files, but an upload alone does not explain the separate command and data connections."],"check":{"prompt":"An FTP client sends a command asking for a remote file. Which connection carries the contents back?","options":["The control connection","The data connection"],"key":1,"why":"The command travels on the control connection. The file itself travels on a separate data connection."}},{"prompt":"A game update arrives in pieces from several players. Each player can share completed pieces while downloading the rest. Which protocol is this?","format":"choice","options":["POP3","BitTorrent","FTP"],"key":1,"answer":"BitTorrent","unit":"","hint":"Look for a protocol in which the receivers also act as suppliers.","explanation":"BitTorrent lets peers exchange pieces of a file. One central server does not need to send the entire update to every player.","tips":["POP3 retrieves email from a mailbox. It has no mechanism for players to share pieces of an update.",null,"An FTP client normally gets a file from a server. Here each player can supply parts to other players."],"check":{"prompt":"A BitTorrent peer has just verified one piece of a film. It is still missing the rest. Can it upload the verified piece to another peer?","options":["Yes, it can share that piece","Only after the whole film arrives"],"key":0,"why":"Each complete, verified piece can be shared while the peer continues downloading other pieces."}}]},{"name":"The TCP/IP stack","items":[{"prompt":"Two apps on one computer receive data from the Internet. Which layer uses TCP port numbers to deliver data to the right app?","format":"choice","options":["Transport","Internet","Link"],"key":0,"answer":"Transport","unit":"","hint":"An IP address identifies a host. What distinguishes the applications on that host?","explanation":"TCP operates at the transport layer and uses port numbers to distinguish application endpoints on the same host.","tips":[null,"The Internet layer routes packets to a host. A destination IP alone cannot select an app on that host.","The link layer delivers frames over a local link. It does not use TCP port numbers to select an app."],"check":{"prompt":"Two TCP services listen on the same IP address. Which destination field distinguishes the services on that host?","options":["IP address","Port number"],"key":1,"why":"The IP address identifies the same host in both cases. The transport layer uses ports to distinguish the services."}},{"prompt":"A router examines a packet’s destination IP address to choose its next hop. Which layer of the four-layer TCP/IP stack handles this decision?","format":"choice","options":["Application","Internet","Link"],"key":1,"answer":"Internet","unit":"","hint":"The decision concerns the route across networks, beyond one local connection.","explanation":"The Internet layer handles IP addressing and routing. The link layer then carries a frame over the chosen local connection.","tips":["Application protocols define services such as web requests. A router can direct the packet without reading the web request.",null,"The link layer handles a frame on one link. The router must first decide which link to use."],"check":{"prompt":"A router has two outgoing networks. Which address does a normal IP routing table look up to choose between them?","options":["Destination IP address","Source MAC address"],"key":0,"why":"The destination IP address identifies the target network. The source MAC address describes the sender on the previous link."}},{"prompt":"An IP packet is ready to travel from a laptop to its local router over Ethernet. Which TCP/IP layer places it in a frame for this hop?","format":"choice","options":["Internet","Transport","Link"],"key":2,"answer":"Link","unit":"","hint":"Focus on the single Ethernet connection between neighbouring devices.","explanation":"The link layer encloses the IP packet in a frame for the local network. Another link can use a different frame on the next hop.","tips":["The Internet layer has already supplied the packet. Ethernet still needs a local envelope for the next hop.","TCP can create a segment for the application, but this stage already has an IP packet ready for transmission.",null],"check":{"prompt":"A router forwards an IP packet onto another Ethernet network. Which local destination must it put in the new frame?","options":["The previous sender’s MAC address","The next hop’s MAC address"],"key":1,"why":"The new frame must reach the next device on the outgoing link. The old sender was on the incoming link."}},{"prompt":"A browser sends a web request using HTTP over TCP. In what order does the sender pass the request down the four-layer TCP/IP stack?","format":"choice","options":["Link → Internet → Transport → Application","Application → Transport → Internet → Link","Application → Internet → Transport → Link"],"key":1,"answer":"Application → Transport → Internet → Link","unit":"","hint":"Start with the browser’s protocol. TCP adds information before IP does.","explanation":"HTTP creates the application request. TCP forms a segment, IP adds addressing, then the link layer sends a frame.","tips":["That is the receiving direction. The browser begins with the application message and works towards the network.",null,"This places IP before TCP. The sender needs the TCP segment ready before it can put that segment inside an IP packet."],"check":{"prompt":"In the four-layer TCP/IP model, a receiver removes an Ethernet frame’s header and trailer. Which layer next processes the enclosed IP packet?","options":["Internet","Application"],"key":0,"why":"The link layer hands the IP packet up to the Internet layer. The application gets its data later."}}]},{"name":"Circuit and packet switching","items":[{"prompt":"A call reserves a fixed amount of capacity on each link of a route until it ends. What happens during a long silence in this circuit-switched call?","format":"choice","options":["The route is set up again when speech resumes","The capacity stays reserved for the call","Other users can borrow the whole reserved capacity"],"key":1,"answer":"The capacity stays reserved for the call","unit":"","hint":"Identify the event that releases the reservation.","explanation":"A circuit keeps its allocated capacity until the connection ends. Silence can leave some of that capacity idle.","tips":["A pause in speech is not a disconnect. The connection stays established until the call ends.",null,"Even during silence, the call keeps its allocated capacity. Other callers cannot use that share."],"check":{"prompt":"A link supports two fixed circuits. Both are allocated, but one caller is silent. Can the link start a third circuit of the same size?","options":["Yes, during the silence","No, both allocations are in use"],"key":1,"why":"A circuit keeps its share of the link throughout the call. Silence does not release an allocation."}},{"prompt":"Many meters send short readings at different times with long gaps between them. Why might packet switching use a shared link efficiently?","format":"choice","options":["Each meter reserves its own channel during the gaps","All readings arrive with the same guaranteed delay","Active meters can use capacity left idle by other meters"],"key":2,"answer":"Active meters can use capacity left idle by other meters","unit":"","hint":"Think about which devices need link capacity at a particular moment.","explanation":"Packets from active meters can share the link as needed. A silent meter has no dedicated capacity sitting unused.","tips":["Holding a separate channel during a gap would leave capacity idle precisely when another meter could use it.","Packets may queue behind other traffic. Delay can vary even when the shared link is used efficiently.",null],"check":{"prompt":"Two sensors share an ordinary packet-switched link. One stops sending. Can the other send packets during that gap?","options":["No, it must leave half the link idle","Yes, if it has data ready"],"key":1,"why":"The link can carry packets from whichever sensor has data to send. A silent sensor needs no reserved share."}},{"prompt":"Packets numbered 1, 2 and 3 take different routes. The receiver gets them in order 2, 1, 3. What lets the receiver restore the original message order?","format":"choice","options":["The sequence numbers","The address of the final router","The destination IP address"],"key":0,"answer":"The sequence numbers","unit":"","hint":"Which piece of information varies with the original position of a packet?","explanation":"The receiver places each part according to its sequence number. The packets can all share a destination and still arrive out of order.","tips":[null,"The last router identifies part of a route. Different paths can change the arrival order without changing the intended order.","The parts can all have the same destination IP address. That address gives no clue about their relative positions."],"check":{"prompt":"A download labels chunks 1, 2 and 3. Chunks 3 and 1 arrive first. Which label identifies the gap between those two positions?","options":["2","4"],"key":0,"why":"The labels describe original positions. The receiver can place 1 and 3 and leave position 2 open."}},{"prompt":"A router’s usual outgoing link fails. Its routing table now lists another working route to the same destination. What can it do with the next packet?","format":"choice","options":["Forward the packet to the new next hop","Reject it because earlier packets used the old link","Wait for a reserved circuit to be rebuilt"],"key":0,"answer":"Forward the packet to the new next hop","unit":"","hint":"The routing table gives the current path for forwarding towards the destination.","explanation":"The router uses the destination IP address to find a suitable next hop. Later packets can take a different route from earlier ones.","tips":[null,"Earlier packets do not commit later packets to the same path. The router can consult its updated table for each packet.","Waiting for a dedicated path is a circuit-switching assumption. The routing table already offers a working packet route."],"check":{"prompt":"A packet network has routes through X and Y. Route X fails and forwarding switches to Y. Must the sender establish a new dedicated circuit first?","options":["No","Yes"],"key":0,"why":"The router can send later packets through Y using its forwarding information. Packet forwarding needs no dedicated circuit."}}]}],"cards":[{"front":"Which email protocols send a message and synchronise a mailbox across devices?","back":"SMTP sends and relays messages. IMAP keeps messages, folders and read flags on the server so devices can see the same mailbox."},{"front":"Name the four layers of the TCP/IP stack from the sender’s application downwards.","back":"Application, Transport, Internet, Link. For a web request these can use HTTP, TCP, IP and Ethernet respectively."},{"front":"Why can packets of one message arrive in a different order?","back":"Packets can follow different routes and encounter different delays. Sequence numbers let a receiving protocol restore the original order."},{"front":"Two computers are connected by a working cable. Why do they still need a common protocol?","back":"The computers need shared rules for the format, meaning and order of messages so each knows how to interpret the other’s data."}]},{"name":"15 · Hardware and virtual machines","skills":[{"name":"Processor design and pipelining","items":[{"prompt":"A RISC processor uses a load/store design. A counter is in memory. Which sequence adds 1 to the counter and saves the new value in memory?","format":"choice","options":["Load into a register, add 1 there, then store the result","Add 1 directly to the counter in memory","Load into a register and add 1 there with no store"],"key":0,"answer":"Load into a register, add 1 there, then store the result","unit":"","hint":"Which instructions can transfer a value between memory and a register?","explanation":"The load copies the value into a register for arithmetic. A store then writes the updated value back to memory.","tips":[null,"In this load/store design ADD works on a register. Writing to memory needs a separate operation.","The register now holds the incremented value, but reading the memory location again would still give the old value."],"check":{"prompt":"Memory location M holds 6. A load/store CPU loads M into R and doubles R. No store follows. What value is still at M?","options":["6","12"],"key":0,"why":"Loading copies the value. Only R changes when the CPU doubles it, so M keeps its original contents."}},{"prompt":"A compiler for a load/store processor keeps a loop counter in a register throughout the loop. What is the main benefit?","format":"choice","options":["Fewer data transfers to and from main memory","A larger instruction set","More addressable locations in main memory"],"key":0,"answer":"Fewer data transfers to and from main memory","unit":"","hint":"Think about where the processor finds the counter on each pass.","explanation":"The processor can read and update the counter in a register instead of loading and storing it on every pass.","tips":[null,"The compiler chooses how to use the processor’s existing instructions. Keeping a variable in a register adds no new instructions.","Moving a counter changes where the program keeps data. It cannot increase the number of addresses the hardware supports."],"check":{"prompt":"A loop updates a total 20 times. The total stays in a register and is stored to memory only at the end. How many stores of the total occur?","options":["Twenty","One"],"key":1,"why":"The loop performs 20 register updates. Only the final write transfers the total back to memory."}},{"prompt":"A processor fetches instruction C while decoding B and executing A. With independent instructions, what is the main gain once the pipeline fills?","format":"choice","options":["Each instruction skips the decoding stage","More instructions can finish per unit of time","The clock must run at a higher frequency"],"key":1,"answer":"More instructions can finish per unit of time","unit":"","hint":"Compare the time between completions with the time taken by one instruction.","explanation":"Overlapping stages raises throughput. An individual instruction still goes through its required stages.","tips":["B is being decoded while A executes. Decoding still happens, just alongside a different instruction’s work.",null,"Overlapping stages can improve the completion rate even if each clock cycle lasts exactly as long as before."],"check":{"prompt":"A three-stage pipeline has one instruction in each stage. Each stage takes one cycle and there are no stalls. How often can an instruction finish?","options":["Every cycle","Every three cycles"],"key":0,"why":"Each cycle advances all three instructions. Once the pipeline fills, the final stage can finish a different instruction each cycle."}},{"prompt":"An interrupt handler shares registers with a paused program. What should happen to values the handler will overwrite but the program still needs?","format":"choice","options":["Copy the handler’s final values into the program","Clear them before starting the handler","Save them before use and restore them before resuming"],"key":2,"answer":"Save them before use and restore them before resuming","unit":"","hint":"The interrupted program needs to resume with its previous working data.","explanation":"Saving the old register values preserves the interrupted program’s state. Hardware or software can restore them when the handler finishes.","tips":["The handler’s final values belong to its own calculation. The paused program needs its earlier register contents back.","Clearing the registers would destroy values that the paused program still needs when it resumes.",null],"check":{"prompt":"A running program needs R to stay at 9. An interrupt handler saves R, uses it to hold 4, then restores it. What does the program see when it resumes?","options":["4","9"],"key":1,"why":"Restoring the saved register replaces the handler’s temporary value with the value the program was using."}}]},{"name":"Parallel processing and virtual machines","items":[{"prompt":"One control unit broadcasts a single instruction to many processing units. Each applies it to a different image pixel at the same time. Which architecture fits?","format":"choice","options":["MIMD","SISD","SIMD"],"key":2,"answer":"SIMD","unit":"","hint":"Count instruction streams separately from data streams.","explanation":"There is one instruction stream and many pixel data streams. This is single instruction, multiple data (SIMD).","tips":["Many processing units do not imply many instruction streams. Here they all obey one broadcast instruction.","There is one instruction stream, but the units are working on different pixels. That gives several data streams.",null],"check":{"prompt":"One instruction tells eight processing units to halve eight different sound samples at once. Which part of this operation is multiple?","options":["The data streams","The instruction streams"],"key":0,"why":"Each unit works on a separate sample. All eight units obey the same instruction."}},{"prompt":"Several processors run independent instruction streams on different sets of weather data at the same time. Which architecture describes this?","format":"choice","options":["SIMD","MISD","MIMD"],"key":2,"answer":"MIMD","unit":"","hint":"Do the processors have to follow the same instructions? Do they all receive the same data stream?","explanation":"The processors run multiple instruction streams on multiple data streams. MISD would use a single shared data stream.","tips":["The first two letters SI mean a single instruction stream. The processors run their own independent sequences.","The last two letters SD mean a single data stream. The processors here work on different weather data sets.",null],"check":{"prompt":"One processor compresses a photo while another sorts a list of names. They run independent programs. Which architecture describes this work?","options":["SIMD","MIMD"],"key":1,"why":"The processors execute different instruction streams on different data streams. Neither has to follow the other’s instructions."}},{"prompt":"A developer needs to test an application on two operating systems at the same time on one physical PC. What can two system virtual machines provide?","format":"choice","options":["A choice of operating system only when the PC starts","Separate guest operating systems on the same hardware","A separate physical processor for every guest"],"key":1,"answer":"Separate guest operating systems on the same hardware","unit":"","hint":"Each guest sees a computer of its own while the physical resources are shared.","explanation":"Each system virtual machine can run its own guest operating system. Both guests can run concurrently on one physical host.","tips":["Choosing one operating system at startup would require a restart to switch. The developer needs both running at once.",null,"A guest can use a virtual CPU that shares host processing time. It does not need its own physical chip."],"check":{"prompt":"Two system virtual machines run on one host. Can a developer restart one guest while leaving the other guest running?","options":["No, both guests must restart","Yes"],"key":1,"why":"Each guest runs its own operating system. Restarting one guest does not require restarting the host."}},{"prompt":"Two virtual machines need 3 GB of RAM each. Their host has only 5 GB and spends much of its time moving pages to disk. Which change best addresses this?","format":"choice","options":["Add more physical RAM to the host","Assign more processor cores to each guest","Give both guests larger RAM limits on the same host"],"key":0,"answer":"Add more physical RAM to the host","unit":"","hint":"Compare the combined memory demand with the physical capacity.","explanation":"The guests alone need 6 GB at once. More physical RAM can reduce slow transfers between memory and disk.","tips":[null,"Extra cores can run more instructions, but they add no space for the pages being moved to disk.","Raising the limits changes how much memory each guest may request. The machine still has only 5 GB of physical RAM."],"check":{"prompt":"Two virtual machines each need 2 GB of RAM at once. The host OS needs another 1 GB. Ignoring other overheads, how much physical RAM covers all three needs?","options":["5 GB","4 GB"],"key":0,"why":"The two guests need 4 GB together. The host also needs 1 GB available at the same time."}}]},{"name":"Logic, storage and simplification","items":[{"prompt":"A full adder receives input bits A = 1 and B = 0, with carry-in = 1. What are its sum bit and carry-out?","format":"choice","options":["Sum 0, carry-out 1","Sum 1, carry-out 0","Sum 1, carry-out 1"],"key":0,"answer":"Sum 0, carry-out 1","unit":"","hint":"Add all three input bits and write the result in two binary digits.","explanation":"The inputs add to 2, which is 10 in binary. The low bit is the sum and the high bit is the carry-out.","tips":[null,"That output accounts for only one input bit set to 1. Include the incoming carry as a third input to the addition.","Both output bits set would represent binary 11, a total of three. Count how many inputs are actually high."],"check":{"prompt":"A full adder has A = 1, B = 1 and carry-in = 1. Which two-bit result is correct, with carry-out written first?","options":["10","11"],"key":1,"why":"Three ones sum to three. Binary 11 gives a carry-out of 1 and a sum bit of 1."}},{"prompt":"An edge-triggered JK flip-flop starts with Q = 1. J and K are both 1 at the next active clock edge. What happens at that edge?","format":"choice","options":["Q holds at 1","Q becomes undefined","Q toggles to 0"],"key":2,"answer":"Q toggles to 0","unit":"","hint":"Recall the JK input pair that makes the stored bit change to its opposite.","explanation":"With J and K both high, the flip-flop toggles once on the active edge. The stored bit changes from 1 to 0.","tips":["A JK flip-flop holds its state when both inputs are 0. Both inputs are high at the active edge here.","The JK design gives a defined action when both inputs are high. Use the current Q to work out the new Q.",null],"check":{"prompt":"An edge-triggered JK flip-flop starts at Q = 0. J and K stay at 1 for two active edges. What is Q after the second edge?","options":["0","1"],"key":0,"why":"The first edge changes Q to 1. The second edge changes it back to 0."}},{"prompt":"An alarm is on when NOT (DoorOpen OR WindowOpen) is true. Which expression gives the same output for every pair of inputs?","format":"choice","options":["(NOT DoorOpen) AND (NOT WindowOpen)","(NOT DoorOpen) OR (NOT WindowOpen)","DoorOpen AND WindowOpen"],"key":0,"answer":"(NOT DoorOpen) AND (NOT WindowOpen)","unit":"","hint":"Try a case with one opening closed and the other open. Then try both closed.","explanation":"By De Morgan’s law, negating the OR requires both individual inputs to be false. The alarm is on only when both are closed.","tips":[null,"If the door is closed but the window is open, this OR would still be true. The original expression is false in that case.","Opening both would make your AND true, but it makes the original expression false. Check which input values need negating."],"check":{"prompt":"A machine stops when NOT (GuardClosed AND PowerOn) is true. Is opening the guard alone enough to stop it while power stays on?","options":["Yes","No, both conditions must fail"],"key":0,"why":"One false input makes the AND false. Negating that result makes the stop condition true."}},{"prompt":"A two-input Karnaugh map has just two 1s, at A = 1, B = 0 and A = 1, B = 1. What is the simplest expression?","format":"choice","options":["NOT B","A","A AND B"],"key":1,"answer":"A","unit":"","hint":"Which input stays constant across the pair of cells?","explanation":"Both cells have A = 1 and the pair covers both values of B. The output therefore depends only on A.","tips":["This would include the cell A = 0, B = 0. It also misses the required cell with A = 1, B = 1.",null,"This picks only the cell where both inputs are 1. The cell with B = 0 must also produce a 1."],"check":{"prompt":"A two-input Karnaugh map has 1s only at X = 0, Y = 0 and X = 1, Y = 0. Which expression describes this pair?","options":["NOT X","NOT Y"],"key":1,"why":"Y stays at 0 across the pair while X changes. The two cells cover every case where Y is false."}}]}],"cards":[{"front":"What is the main aim of pipelining in a processor?","back":"Different instructions can occupy different stages at the same time. This increases the number of instructions completed per second when stalls are rare."},{"front":"How do SIMD and MIMD differ if both work on multiple data streams?","back":"SIMD applies one instruction stream to many data streams. MIMD permits independent instruction streams, so processors can perform different tasks."},{"front":"What extra input does a full adder have compared with a half adder?","back":"A full adder accepts a carry-in from the previous bit position as well as the two input bits. Both types produce a sum bit and a carry-out."},{"front":"How does a typical RISC instruction set differ from a typical CISC one?","back":"RISC favours simple, often fixed-length instructions. CISC can include more complex instructions that combine several operations."}]},{"name":"16 · System software","skills":[{"name":"Processes and scheduling","items":[{"prompt":"A process is blocked only by a disk read. The kernel handles the completion interrupt. Another process keeps the CPU. Where does the first process go?","format":"choice","options":["Into the ready queue","Back into the blocked state","Straight into the running state"],"key":0,"answer":"Into the ready queue","unit":"","hint":"Is the first process waiting for data or for processor time now?","explanation":"The read has finished, so the process can run. It is ready until the scheduler gives it the CPU.","tips":[null,"A blocked process still needs an event to happen. The disk has already supplied the data.","The CPU is still running another process. Finishing a disk read does not give this one the CPU."],"check":{"prompt":"A print job needs a reply from the printer before it can continue. The CPU is free but the reply has yet to arrive. Is the job ready?","options":["No, it is blocked","Yes, it can run"],"key":0,"why":"Free processor time cannot supply the missing reply."}},{"prompt":"In round robin, A is running and B then C are waiting. A uses its whole time slice and still needs the CPU. What happens next?","format":"choice","options":["C runs and A queues ahead of B","B runs and A queues behind C","A runs again and B stays at the front"],"key":1,"answer":"B runs and A queues behind C","unit":"","hint":"Track the front and back of the ready queue when a time slice ends.","explanation":"The timer interrupt ends A's turn. A joins the back of the queue, leaving B at the front and C next.","tips":["B was ahead of C. Ending A’s turn leaves the two waiting jobs in their original order.",null,"A has spent its whole turn. Giving A a second turn now would make the waiting jobs skip theirs."],"check":{"prompt":"In round robin, X is running and Y then Z are waiting. X finishes its task early. Who gets the CPU next?","options":["Z","Y"],"key":1,"why":"Y is first in the queue. X has finished, so it does not rejoin the queue."}},{"prompt":"A has 3 ms left to run. B arrives needing 2 ms. No other jobs exist. What does shortest remaining time scheduling do?","format":"choice","options":["Give both jobs alternating 1 ms slices","Finish A before starting B","Pause A and run B"],"key":2,"answer":"Pause A and run B","unit":"","hint":"Compare the time each job still needs, even if one is already running.","explanation":"B needs 2 ms and A still needs 3 ms. This scheduler can interrupt A to run the shorter job.","tips":["Fixed turns belong to round robin. Here the decision depends on how much work each job has left.","The scheduler can interrupt a running job. Compare the remaining times again when B arrives.",null],"check":{"prompt":"Under shortest remaining time, a running job has 1 ms left when a new job needing 4 ms arrives. Which runs now?","options":["The running job","The new job"],"key":0,"why":"Only the time still needed matters. The running job can finish sooner."}},{"prompt":"Jobs P, Q and R arrived in that order while the CPU was busy. They need 5, 1 and 3 ms. Which runs first under shortest job first?","format":"choice","options":["P","R","Q"],"key":2,"answer":"Q","unit":"","hint":"All three are waiting when the CPU becomes free. Which job takes least time?","explanation":"Q takes just 1 ms. First come first served would select P because it arrived earliest.","tips":["P arrived first but also needs the most CPU time. Arrival order alone would favour P.","R is shorter than P. Check the remaining duration before choosing the shortest of all three.",null],"check":{"prompt":"A CPU becomes free with two jobs waiting. X arrived first and needs 6 ms. Y needs 2 ms. Which policy would choose X?","options":["Shortest job first","First come first served"],"key":1,"why":"X leads by arrival time, while Y has the shorter run time."}}]},{"name":"Virtual memory","items":[{"prompt":"An OS divides a program into separate code, data and stack regions. Each can have a different length. Which method is this?","format":"choice","options":["Fixed-size paging","Round robin","Segmentation"],"key":2,"answer":"Segmentation","unit":"","hint":"Does the operating system divide memory by purpose or by equal size?","explanation":"Segments can follow the logical parts of a program and vary in size. Pages use a fixed size.","tips":["Each page would have the same capacity. These regions can grow to different sizes.","Round robin divides CPU time into turns. The question describes how a program occupies memory.",null],"check":{"prompt":"A program is split into equal 4 KiB blocks. Each block fits any free slot of the same size in RAM. What is the RAM slot called?","options":["A frame","A page"],"key":0,"why":"A frame is the physical space in RAM. A page is the block placed there."}},{"prompt":"An editor needs a valid page that is on disk but absent from RAM. A free frame is available. How should the OS handle the page fault?","format":"choice","options":["Load the page into the frame and update the page table","Read the empty frame as if it held the page","Remove a page from another frame before loading this one"],"key":0,"answer":"Load the page into the frame and update the page table","unit":"","hint":"Check whether the OS actually needs to make space first.","explanation":"The OS loads the page into the free frame. It records the new mapping so the interrupted instruction can retry.","tips":[null,"An available frame is just space. It does not yet contain the editor’s data.","Eviction makes space. Check whether any frame is already free before removing useful data."],"check":{"prompt":"A required page is on disk and absent from RAM. Every frame is occupied. Must the OS free a frame to load the page?","options":["No","Yes"],"key":1,"why":"The incoming page needs a frame. This time there is no free one."}},{"prompt":"All frames are full. Pages J, K and L were last used 2, 7 and 1 seconds ago. Which page will a least recently used policy replace?","format":"choice","options":["J","K","L"],"key":1,"answer":"K","unit":"","hint":"Which page has been untouched for the longest time?","explanation":"K was last used 7 seconds ago, earlier than either J or L. It has been idle the longest.","tips":["J was used only 2 seconds ago. One of the other pages has waited longer since its last use.",null,"A gap of 1 second makes L the most recently used page. Check which end of the time scale to use."],"check":{"prompt":"Until now X was the least recently used of pages X and Y. The CPU has just read X. Which page would be replaced next under that policy?","options":["Y","X"],"key":0,"why":"Reading X makes it the most recent of the two, so Y has been idle longer."}},{"prompt":"Several apps repeatedly need pages that other apps just evicted. The disk is busy but little useful work gets done. What is happening?","format":"choice","options":["Disk thrashing","A single page fault at start-up","A normal change of CPU time slice"],"key":0,"answer":"Disk thrashing","unit":"","hint":"Look for the repeated transfers that keep useful work from progressing.","explanation":"The active pages do not all fit in RAM. The OS spends much of its time moving pages between memory and disk.","tips":[null,"An initial page load ends when the data arrives. Here the same pages keep leaving and returning.","A timer can switch jobs without moving pages to disk. Look at what keeps the disk busy."],"check":{"prompt":"Three apps compete for frames. Closing one lets the others keep all their active pages in RAM. What should happen to disk paging?","options":["It should increase","It should decrease"],"key":1,"why":"The remaining apps can reuse pages in RAM instead of repeatedly loading them from disk."}}]},{"name":"Translation and notation","items":[{"prompt":"A compiler reads total + 2 and produces an identifier token, an operator token and an integer token. Which stage did this?","format":"choice","options":["Lexical analysis","Code generation","Syntax analysis"],"key":0,"answer":"Lexical analysis","unit":"","hint":"Which stage turns groups of source characters into tokens?","explanation":"Lexical analysis recognises each token. Syntax analysis then checks whether the token sequence follows the grammar.","tips":[null,"Code generation produces instructions for a target machine. An identifier token is still a source symbol.","A syntax check needs a sequence of tokens to examine. The compiler is still forming those tokens."],"check":{"prompt":"A compiler has already formed tokens. It now rejects a closing bracket with no matching opening bracket. Which stage found the problem?","options":["Syntax analysis","Code generation"],"key":0,"why":"The bracket is a valid token but its position breaks the grammar."}},{"prompt":"A BNF rule reads <id> ::= <letter> <digit>. Each letter or digit is one character. Which text matches that rule exactly?","format":"choice","options":["7M","M7","M77"],"key":1,"answer":"M7","unit":"","hint":"Check the order as well as the number of characters.","explanation":"M7 has one letter then one digit. 7M starts with a digit and M77 has one extra digit.","tips":["The two characters have the required types in reverse order. Read the rule from left to right.",null,"The rule allows one digit. It contains no instruction to repeat that digit position."],"check":{"prompt":"The rule <tag> ::= <digit> <letter> <letter> uses one character per symbol. Which string fits exactly?","options":["44B","4AB"],"key":1,"why":"The second position must contain a letter, so the second 4 in 44B breaks the rule."}},{"prompt":"A calculator evaluates 8 3 − 2 × in Reverse Polish notation. What value remains on the stack?","format":"choice","options":["2","10","−10"],"key":1,"answer":"10","unit":"","hint":"Apply each operator to the two top values. Keep their original order for subtraction.","explanation":"The first operator computes 8 − 3 = 5. The next computes 5 × 2 = 10.","tips":["The 2 is a new operand. The earlier subtraction has already left a value for it to multiply.",null,"For subtraction, the first value popped is the right operand. Keep the earlier value on the left."],"check":{"prompt":"A stack calculator reads 9 4 − in Reverse Polish notation. Which calculation does it perform?","options":["4 − 9","9 − 4"],"key":1,"why":"The calculator pops 4 first and subtracts it from the next value, 9."}},{"prompt":"A compiler replaces a calculation of 6 × 4 with the constant 24 so the program does less work each time it runs. What is this an example of?","format":"choice","options":["Lexical analysis","Syntax checking","Optimisation"],"key":2,"answer":"Optimisation","unit":"","hint":"The expression was already valid. What has improved?","explanation":"Evaluating a constant expression during compilation avoids repeating that work at run time and preserves the result.","tips":["Recognising each number and operator as a token would leave the multiplication to be carried out.","The original calculation was already valid. A grammar check alone would leave it unchanged.",null],"check":{"prompt":"A compiler knows nothing about input n. Which whole expression can it replace with a single number before the program runs?","options":["8 + 2","8 + n"],"key":0,"why":"Both values in 8 + 2 are fixed. The other expression depends on the input."}}]}],"cards":[{"front":"A process is waiting for keyboard input. Is it ready or blocked?","back":"Blocked. It needs an input event before it can run. A ready process is only waiting for CPU time."},{"front":"How does a page differ from a frame in a paging system?","back":"A page is a fixed-size block of virtual memory. A frame is an equal-sized slot in RAM that can hold one page."},{"front":"How can an interpreter run source code without saving a separate executable?","back":"It analyses and executes instructions as the program runs. It can use an internal representation without producing a standalone file."},{"front":"What stops one long job keeping the CPU throughout a round robin schedule?","back":"A timer interrupt ends its time slice. A job that still needs the CPU rejoins the back of the ready queue."}]},{"name":"17 · Security","skills":[{"name":"Encryption and keys","items":[{"prompt":"A museum wants to send a private note to an archive using public-key encryption. Both have verified encryption key pairs. Which key encrypts the note?","format":"choice","options":["The archive's public key","The archive's private key","The museum's public key"],"key":0,"answer":"The archive's public key","unit":"","hint":"Which organisation should be able to decrypt the note with its own private key?","explanation":"The museum uses the recipient's public key. The archive keeps the matching private key to decrypt the note.","tips":[null,"The archive keeps this key secret. It cannot be the key it distributes to senders.","The matching private key belongs to the museum. Think about who needs to read the note."],"check":{"prompt":"A clinic receives a file encrypted with the clinic’s verified public encryption key. Whose private key is needed to read it?","options":["The clinic’s","The sender’s"],"key":0,"why":"The clinic holds the private key that matches the public key used for this file."}},{"prompt":"A camera encrypts a recording with a secret key. A player decrypts it with the same key. Which method is in use?","format":"choice","options":["Symmetric encryption","Digital signing","Asymmetric encryption"],"key":0,"answer":"Symmetric encryption","unit":"","hint":"Count the distinct keys used to encrypt and decrypt the recording.","explanation":"Symmetric encryption uses the same secret key for both operations. A public-key system uses a pair of different keys.","tips":[null,"A signature helps verify a recording’s origin and integrity. The player here is recovering private content.","That would use two different, related keys. Compare the keys held by the camera and the player."],"check":{"prompt":"A school shares an encryption key openly and keeps a different, matching key private for decryption. Which method is this?","options":["Asymmetric encryption","Symmetric encryption"],"key":0,"why":"The school uses a pair of different keys, each with its own role."}},{"prompt":"A device encrypts the message GATE OPEN and sends the encrypted result. What is that result called before the receiver decrypts it?","format":"choice","options":["A digital certificate","Ciphertext","Plaintext"],"key":1,"answer":"Ciphertext","unit":"","hint":"Distinguish the readable input from the output of encryption.","explanation":"GATE OPEN is the plaintext. Encryption produces ciphertext, which the receiver can decrypt to recover the message.","tips":["A certificate links an identity to a public key. It is not the encrypted form of a command.",null,"Plaintext is the message available before encryption and again after successful decryption."],"check":{"prompt":"A tablet successfully decrypts a private message and displays the words MEET AT NOON. What are the displayed words called?","options":["Ciphertext","Plaintext"],"key":1,"why":"Decryption has recovered the readable message."}},{"prompt":"Two laboratories have equipment for quantum key distribution. What can this equipment establish for later encrypted communication?","format":"choice","options":["A certificate for each laboratory's website","A digital signature on each report","A shared secret key"],"key":2,"answer":"A shared secret key","unit":"","hint":"Think about what the two sites need in common for symmetric encryption.","explanation":"The laboratories use quantum signals to establish a shared secret key. A separate encryption system can use that key.","tips":["A certificate authority checks an identity and certifies a public key. No website is being certified here.","A signature is created for specific content. The laboratories are preparing before exchanging any reports.",null],"check":{"prompt":"Two sites have established a secret key using quantum key distribution. Has that step alone encrypted the next video call?","options":["Yes, the video is already encrypted","No, the call still needs encryption"],"key":1,"why":"Establishing a key and using it to encrypt the video are separate operations."}}]},{"name":"Signatures and certificates","items":[{"prompt":"A publisher wants anyone to verify its public timetable. Which key must the publisher use to create its digital signature?","format":"choice","options":["A reader's public encryption key","The publisher's public verification key","The publisher's private signing key"],"key":2,"answer":"The publisher's private signing key","unit":"","hint":"Which key is kept under the publisher's control?","explanation":"The publisher signs with its private key. Readers can verify the signature using its trusted public key.","tips":["This key is for sending private content to one reader. The timetable must be verifiable by everyone.","Every reader can obtain this key. Readers use it to check a signature someone else created.",null],"check":{"prompt":"A club signs a fixture list. You have the list and its signature. Which of the club’s keys should you obtain to verify it?","options":["Its private signing key","Its trusted public verification key"],"key":1,"why":"The club keeps the signing key private and makes its verification key available to readers."}},{"prompt":"A reader verifies a signed notice with the council's trusted public key. The council controls its private key. What does the valid signature support?","format":"choice","options":["Every claim in the notice is true","The council signed these exact contents","Only the council can read the notice"],"key":1,"answer":"The council signed these exact contents","unit":"","hint":"A signature checks origin and integrity. What can it say about the text?","explanation":"The signature links the contents to the signing key. It leaves the text readable and cannot establish whether the claims are true.","tips":["The council could sign a notice containing a typing error. Verification does not check the facts.",null,"A signed notice can be displayed in public. Signing does not restrict who can read it."],"check":{"prompt":"An organiser signs an incorrect start time by mistake. Can the unchanged announcement still have a valid signature?","options":["No","Yes"],"key":1,"why":"The signature covers the exact text the organiser signed, including the mistake."}},{"prompt":"A library applies for a certificate that validates control of its web domain. What must the certificate authority check before issuing it?","format":"choice","options":["The applicant controls the requested domain","The site stores every message in encrypted form","Each library reader has a personal key pair"],"key":0,"answer":"The applicant controls the requested domain","unit":"","hint":"What exactly is the library asking the authority to certify?","explanation":"The authority checks control of the requested domain before certifying the association between the name and the public key.","tips":[null,"Storage settings concern saved data. They do not show who controls a domain.","The applicant is the website operator. A reader’s keys say nothing about the operator’s domain."],"check":{"prompt":"A college wants a trusted third party to certify its website’s public key for its domain. Who issues that certificate?","options":["A certificate authority","A visiting student"],"key":0,"why":"The authority checks the applicant’s control of the domain and signs the certificate."}},{"prompt":"A browser receives a server certificate for a theatre's website. Which two things does the issuing authority's signature on the certificate link?","format":"choice","options":["The domain name and the server's private key","The certified domain name and a public key","The public key and a visitor's session key"],"key":1,"answer":"The certified domain name and a public key","unit":"","hint":"The certificate can be sent openly to any visitor.","explanation":"The authority signs certificate data that includes the domain and public key. The server keeps its private key secret.","tips":["Visitors can read the certificate. The server’s private key must remain secret.",null,"The same certificate can be shown to many visitors. Each connection has its own session keys."],"check":{"prompt":"Two browsers connect to the same secure site using different session keys. Can the server present the same valid certificate to both?","options":["Yes","No"],"key":0,"why":"The certificate identifies the site and its public key independently of any one session."}}]},{"name":"Secure connections","items":[{"prompt":"A ticket app exchanges booking details with its server. Which task is a direct use of Transport Layer Security (TLS)?","format":"choice","options":["Protecting the details while they travel","Choosing which seats each visitor may reserve","Encrypting stored backups after the connection closes"],"key":0,"answer":"Protecting the details while they travel","unit":"","hint":"Identify the part of the booking process that uses a live connection.","explanation":"TLS protects data in transit between endpoints. The app manages permissions and must arrange storage protection separately.","tips":[null,"The booking application applies seat permissions. A protected connection can carry either decision.","A backup is data at rest. Its protection depends on how it is stored after the transfer."],"check":{"prompt":"A gallery uses TLS to send photos to a customer. Which step falls within the protection of that connection?","options":["Storing a downloaded photo on a laptop","Transferring the photo data"],"key":1,"why":"TLS protects data between the two endpoints during the transfer."}},{"prompt":"A browser opens a shop's site. The certificate is current and from a trusted issuer, but covers only a different domain. What should happen?","format":"choice","options":["The browser should accept it until the expiry date","The browser should reject the identity check","The browser should accept any site from that issuer"],"key":1,"answer":"The browser should reject the identity check","unit":"","hint":"Which site did the browser intend to contact?","explanation":"The host name must match a name covered by the certificate. A trusted issuer and a valid date alone cannot establish that match.","tips":["The dates show when a certificate is valid. They cannot establish which site it identifies.",null,"One issuer can certify many unrelated sites. Check the specific name on this certificate."],"check":{"prompt":"A trusted certificate names only library.example and is within its validity period. Which address passes the name check?","options":["catalogue.example","library.example"],"key":1,"why":"The certificate names library.example only. It does not cover catalogue.example."}},{"prompt":"A browser and server complete a modern TLS handshake. What normally protects the page contents as they travel over the connection?","format":"choice","options":["A signature on the website name alone","The server's public certificate alone","Symmetric encryption using traffic keys"],"key":2,"answer":"Symmetric encryption using traffic keys","unit":"","hint":"Separate the identity check from protection of the data that follows.","explanation":"The handshake establishes keys. TLS uses symmetric encryption with integrity checks to protect the data sent in each direction.","tips":["A signature on the name covers that name. It cannot provide confidentiality for the page data.","The certificate helps authenticate the server. It is public, so it cannot serve as a secret traffic key.",null],"check":{"prompt":"A secure chat connection has established its traffic keys. What does it use to encrypt a long stream of messages?","options":["Symmetric encryption","Certificate validation"],"key":0,"why":"The endpoints use traffic keys for the message data. Certificate validation checks identity."}},{"prompt":"A weather station sends sensor values over TLS. A reading arrives unchanged, but the sensor was faulty. What can TLS establish here?","format":"choice","options":["The receiving database will keep the reading secret","The temperature was measured accurately","The protected data retained its integrity in transit"],"key":2,"answer":"The protected data retained its integrity in transit","unit":"","hint":"Where does protection of this connection start and end?","explanation":"Integrity checks cover the transmitted data. A faulty reading can still travel intact from the station to the server.","tips":["Database access happens after delivery. It requires separate controls on the receiving system.","The sensor made its measurement before the transfer began. A secure connection cannot calibrate it.",null],"check":{"prompt":"A cashier types the wrong price. The server receives exactly that price over TLS. Which property held during the transfer?","options":["Data integrity","Price accuracy"],"key":0,"why":"The transmitted value arrived unchanged, even though it was entered incorrectly."}}]}],"cards":[{"front":"Which key decrypts a message encrypted with a receiver's public encryption key?","back":"The receiver's matching private key. The receiver can share the public key while keeping the private key secret."},{"front":"An artist publishes a signed image for anyone to download. What does a viewer need to verify its signature?","back":"The image, its signature and the artist's trusted public verification key. Changing the signed image invalidates the original signature."},{"front":"Does TLS automatically protect a file after the receiving server saves it to disk?","back":"No. TLS protects the transfer. The server needs separate controls to protect the saved file."},{"front":"Two devices use symmetric encryption. Why must both protect the shared key?","back":"Both use that secret to decrypt messages. Each device must keep it available only to authorised users or software."}]},{"name":"18 · Artificial intelligence","skills":[{"name":"Graphs and pathfinding","items":[{"prompt":"A map uses one vertex per station and one edge per direct rail link. A planner wants the route with the least riding time. What should each edge store?","format":"choice","options":["Minutes to ride that link","Number of daily trains on that link","Distance to the station in kilometres"],"key":0,"answer":"Minutes to ride that link","unit":"","hint":"Which quantity should add up along a route?","explanation":"The sum of the edge weights should equal the total riding time, so each weight needs to be a duration.","tips":[null,"Frequency tells you how often a train runs. It gives no duration for the ride.","A longer express route can be faster than a short stopping service. Kilometres alone miss that difference."],"check":{"prompt":"A driver wants to minimise the total toll paid on a journey. Each road is one edge. What weight belongs on each edge?","options":["The toll on that road","The speed limit on that road"],"key":0,"why":"Adding the individual tolls gives the total payment for a route."}},{"prompt":"Dijkstra's algorithm has three unvisited vertices left. Their tentative distances from the start are P = 6, Q = 4 and R = 5. Which is visited next?","format":"choice","options":["Q","P","R"],"key":0,"answer":"Q","unit":"","hint":"Compare the current distances from the start.","explanation":"Dijkstra's algorithm selects the unvisited vertex with the smallest tentative distance. Q has the minimum of 4.","tips":[null,"P has the largest tentative distance. Dijkstra’s algorithm starts with the lowest available cost.","R is cheaper than P, but there is another unvisited vertex whose tentative distance is smaller."],"check":{"prompt":"In Dijkstra’s algorithm, X at distance 1 is already visited. Of the two unvisited vertices Y at 7 and Z at 3, which comes next?","options":["Y","Z"],"key":1,"why":"Compare only the unvisited vertices. The distance of 3 is smaller than 7."}},{"prompt":"A path to B currently costs 8. Dijkstra's algorithm reaches A at cost 3 and examines the edge from A to B of cost 2. What is B's new cost?","format":"choice","options":["2","5","8"],"key":1,"answer":"5","unit":"","hint":"Calculate the cost of the whole route via A before comparing it with 8.","explanation":"The route via A costs 3 + 2 = 5. Since 5 is lower than 8, B's tentative distance falls to 5.","tips":["That covers only the edge from A to B. Include the cost of reaching A from the start.",null,"That is the earlier estimate. Check if the route through A offers a lower total."],"check":{"prompt":"A vertex has tentative distance 4. A new route reaches it at cost 3 + 2. Which distance should Dijkstra’s algorithm keep?","options":["5","4"],"key":1,"why":"The new route costs 5, so it cannot improve the existing distance of 4."}},{"prompt":"A* has two candidates. P costs 2 so far with 5 estimated to go. Q costs 4 so far with 1 estimated to go. Which does A* select next?","format":"choice","options":["P","Both have equal priority","Q"],"key":2,"answer":"Q","unit":"","hint":"For each candidate, combine the cost so far with the estimate to the goal.","explanation":"P scores 2 + 5 = 7 and Q scores 4 + 1 = 5. A* selects the lower estimated total, so Q is next.","tips":["P costs less to reach, but its remaining journey looks longer. Include both parts of the journey.","The saving so far and the difference in estimated costs to go are different sizes. Add each pair.",null],"check":{"prompt":"A* reaches X at cost 1 with 3 estimated to go. It reaches Y at cost 3 with 1 estimated to go. Are their estimated totals equal?","options":["Yes","No"],"key":0,"why":"The two estimates are 1 + 3 and 3 + 1. Both total 4."}}]},{"name":"Learning from examples","items":[{"prompt":"A fruit sorter learns from photos, each labelled ripe or unripe by an expert. Which learning method uses these labels as targets?","format":"choice","options":["Reinforcement learning","Unsupervised clustering","Supervised learning"],"key":2,"answer":"Supervised learning","unit":"","hint":"What information accompanies every training photo?","explanation":"Each example has a known target class. Training can compare the model's prediction with that label.","tips":["The expert gives the correct category with each image. There is no reward for taking an action.","Clustering discovers groups without target classes. The expert has already supplied a class for each photo.",null],"check":{"prompt":"A system learns from emails marked spam or genuine. Which part of each training example supplies the target?","options":["The number of words in the email","The attached category"],"key":1,"why":"The category is what the system should predict. Word count can be an input."}},{"prompt":"A music app groups tracks by patterns in tempo and pitch. It receives no genre labels or rewards. Which approach fits?","format":"choice","options":["Unsupervised learning","Supervised classification","Reinforcement learning"],"key":0,"answer":"Unsupervised learning","unit":"","hint":"Is the app trying to reproduce supplied answers or discover groups?","explanation":"The groups emerge from similarities in the data. No target category is supplied for any track.","tips":[null,"Tempo and pitch describe a track. Neither tells the model the correct genre to predict.","The app has no feedback on whether an action earned a good or bad result."],"check":{"prompt":"A library has unlabelled borrowing records and wants to discover groups of readers with similar habits. Which task fits?","options":["Clustering","Predicting a supplied category"],"key":0,"why":"The library wants groups to emerge from the patterns in its records."}},{"prompt":"A robot learns by trial in a maze. It earns a reward for reaching the exit and a penalty for each move. Which method fits?","format":"choice","options":["Supervised classification","Reinforcement learning","Unsupervised clustering"],"key":1,"answer":"Reinforcement learning","unit":"","hint":"The robot receives feedback after actions, with no examples of the best route.","explanation":"Reinforcement learning uses rewards from actions to improve later choices. A per-move penalty favours shorter successful routes.","tips":["The robot gets a score for its actions. Nobody supplies the correct move at each junction.",null,"The robot is choosing moves to reach a goal. Grouping similar maze positions alone cannot rate those moves."],"check":{"prompt":"A game agent gets 10 points for winning and loses 1 per move. Which winning game earns the greater total reward?","options":["A game lasting 5 moves","A game lasting 3 moves"],"key":1,"why":"Both wins earn 10 points. Three moves incur a smaller penalty than five."}},{"prompt":"A bike shop records journey lengths and actual travel times. It wants to predict the time in minutes for a new length. Which task fits?","format":"choice","options":["Clustering","Regression","Classification"],"key":1,"answer":"Regression","unit":"","hint":"Consider whether the required output is a numerical estimate or a category.","explanation":"Regression learns a relationship between length and travel time to predict a numerical value for a new trip.","tips":["Grouping similar journeys gives groups, while the recorded travel times supply values to predict.",null,"A category such as short or long would suit classification. The shop wants a duration in minutes."],"check":{"prompt":"A model learns from trips labelled on time or late. It must choose one of those two labels for a new trip. What is the task?","options":["Classification","Regression"],"key":0,"why":"The output is one of two categories, even if the input includes numerical journey times."}}]},{"name":"Neural networks","items":[{"prompt":"A neuron receives inputs 1 and 2 with respective weights 3 and 1. It has zero bias. What is its weighted sum before activation?","format":"choice","options":["3","5","7"],"key":1,"answer":"5","unit":"","hint":"Pair each input with its own weight, multiply the pairs, then add.","explanation":"The first input contributes 1 × 3 = 3. The second contributes 2 × 1 = 2. Their sum is 5.","tips":["Adding the inputs ignores their weights. The first input alone contributes 3 before the second is included.",null,"Swapping the weights would give 1 × 1 + 2 × 3. Keep each weight paired with its own input."],"check":{"prompt":"A neuron has zero bias. The inputs 3 and 2 have weights 0 and 2 respectively. What is the weighted sum before activation?","options":["7","4"],"key":1,"why":"The first input contributes 3 × 0 = 0. The second contributes 2 × 2 = 4."}},{"prompt":"An image model learns edges in early hidden layers and more complex shapes in later layers. Which feature makes it a deep neural network?","format":"choice","options":["A large number of input pixels","Many labelled training images","Multiple hidden layers"],"key":2,"answer":"Multiple hidden layers","unit":"","hint":"Consider the structure of the model itself.","explanation":"Depth comes from successive layers of learned processing. Each layer can combine features from earlier layers.","tips":["A high-resolution image can feed a network with just one hidden layer. Count the layers in sequence.","The number of examples describes the training set. It does not change the structure of the network.",null],"check":{"prompt":"Network X has one hidden layer of 100 neurons. Y has three hidden layers of 10 neurons each. Which network is deeper?","options":["Y","X"],"key":0,"why":"Y has more successive hidden layers even though it has fewer hidden neurons overall."}},{"prompt":"During training, a network predicts 6 when the target is 8. What does backpropagation help calculate before the weights are updated?","format":"choice","options":["How changing each weight affects the error","A replacement target for this training example","The label to assign to every unseen example"],"key":0,"answer":"How changing each weight affects the error","unit":"","hint":"The target is already known. Which adjustable parts of the network contributed to the error?","explanation":"Backpropagation works backwards through the layers to calculate error gradients. Training uses these to adjust weights.","tips":[null,"The target is the reference for measuring error. Training adjusts the model to approach that reference.","A prediction for a new example requires that example as input. The current step uses a known training error."],"check":{"prompt":"A network predicts 4 for a training example whose known target is 7. Which should training adjust to improve the prediction?","options":["The example’s known target","The network’s weights"],"key":1,"why":"The target stays fixed. The error guides changes to the weights."}},{"prompt":"A camera uses a trained network with fixed weights to identify a new bird photo. What happens during this prediction?","format":"choice","options":["The input passes through layers to produce an output","The network adjusts its weights using a known error","The network first needs the correct label for the photo"],"key":0,"answer":"The input passes through layers to produce an output","unit":"","hint":"This is a prediction step. Does the model need a training error here?","explanation":"A forward pass uses the learned weights to produce a prediction. It needs no target label or weight update.","tips":[null,"Weight updates are a training step. The camera is using the weights it has already learned.","The bird’s identity is what the camera is trying to predict. A label would help evaluate the prediction later."],"check":{"prompt":"A trained model reads a new handwritten digit using fixed weights. Does it need backpropagation just to predict the digit?","options":["No","Yes"],"key":0,"why":"A forward pass produces a prediction. Backpropagation helps during training."}}]}],"cards":[{"front":"In a route graph, what could a vertex, an edge and a weight represent?","back":"A vertex could be a town, an edge a direct road between two towns and its weight the travel time along that road."},{"front":"A model learns from past sales to predict tomorrow's revenue. Is the target a class or a regression value?","back":"A regression value. The target is a numerical amount, whereas predicting high or low sales would use categories."},{"front":"Why do training examples with known answers help a neural network learn?","back":"The network compares its predictions with the targets. Backpropagation helps calculate how to adjust weights to reduce the error."},{"front":"What two costs does A* combine to prioritise a vertex?","back":"The known cost from the start to that vertex and a heuristic estimate of the remaining cost to the goal. A* adds them."}]},{"name":"Python OOP","skills":[{"name":"Classes and constructors","items":[{"prompt":"The Python class Kite has an initialiser __init__(self, colour, size). Which call creates a red kite of size 3?","format":"choice","options":["Kite(\"red\", 3)","Kite(self, \"red\", 3)","Kite(3, \"red\")"],"key":0,"answer":"Kite(\"red\", 3)","unit":"","hint":"Which argument does Python supply when it calls the initialiser?","explanation":"Python passes the new instance as self. The two arguments you supply bind to colour and size, in that order.","tips":[null,"The new kite is passed into __init__ automatically. Adding self here supplies an extra argument.","The first supplied value fills colour. With these arguments, the colour would be 3."],"check":{"prompt":"The Python class Grid has __init__(self, rows, cols). Which call requests 2 rows and 5 columns?","options":["Grid(5, 2)","Grid(2, 5)"],"key":1,"why":"Python supplies the Grid instance. The next two values fill rows and cols in order."}},{"prompt":"Inside a drone’s __init__(self, speed) method, which line saves speed as a public attribute of this particular drone?","format":"choice","options":["speed = speed","self.speed = speed","speed = self.speed"],"key":1,"answer":"self.speed = speed","unit":"","hint":"Look at what receives the value on the left of the assignment.","explanation":"Assigning to self.speed writes to the drone. A bare speed is a local name inside this method.","tips":["This assigns the local parameter to itself. No part of the drone is updated.",null,"The right side tries to read a drone attribute. The left side would update only a local name."],"check":{"prompt":"In a Python method, n holds a new page count. Which line stores it on the current book?","options":["pages = n","self.pages = n"],"key":1,"why":"Writing to self.pages keeps the count on this book after the method finishes."}},{"prompt":"Each new Lamp starts with its own self.level = 1. What does this code display?\na = Lamp()\nb = Lamp()\na.level = 4\nprint(b.level)","format":"choice","options":["4","5","1"],"key":2,"answer":"1","unit":"","hint":"Count the calls to Lamp(). Which instance does the final assignment change?","explanation":"The two calls create separate lamps. Only a receives the new level, so b still has its starting value.","tips":["Level 4 belongs to a. The second call to Lamp() created a separate object for b.","Nothing adds the two levels. The print statement reads a single attribute.",null],"check":{"prompt":"Each new Python Counter starts with self.total = 0. After p = Counter(), q = Counter() and q.total = 6, what is p.total?","options":["0","6"],"key":0,"why":"The calls created two counters. Only the counter named q received an update."}},{"prompt":"A robot starts at x = 2. Its move() method adds 1 to its own x. What does this code display?\nr = Robot()\ns = r\ns.move()\nprint(r.x)","format":"choice","options":["1","3","2"],"key":1,"answer":"3","unit":"","hint":"How many times does the code call Robot()?","explanation":"Both names refer to the same robot. The move through s changes the x value that r sees from 2 to 3.","tips":["One is the distance moved. The robot already had a starting position.",null,"Assigning s = r gives the same robot another name. Moving through s is visible through r."],"check":{"prompt":"In Python, a purse p has p.coins = 4. After spare = p and p.coins = 7, what is spare.coins?","options":["7","4"],"key":0,"why":"Both names point to one purse, so reading through spare shows the updated balance."}}]},{"name":"Private data and getters","items":[{"prompt":"A Sensor stores self.__reading. Inside the same class, which getter body lets a caller use the number in a calculation?","format":"choice","options":["print(self.__reading)","return self.reading","return self.__reading"],"key":2,"answer":"return self.__reading","unit":"","hint":"Check both the attribute spelling and how a value reaches the caller.","explanation":"A return statement sends the stored number to the caller. Printing alone leaves the caller with None. The underscores are part of the name.","tips":["Printing displays a number. The calling calculation would receive None.","The name reading lacks the two leading underscores used to store the value.",null],"check":{"prompt":"A Python class stores self.__price. Which line in its getter lets the caller add tax to that price?","options":["return self.__price","print(self.__price)"],"key":0,"why":"The caller can use the returned price in an expression. Console output cannot supply the value."}},{"prompt":"A Python method get_cost(self) returns an integer. Which expression calls it on the object trip and doubles the result?","format":"choice","options":["trip.get_cost() * 2","trip.get_cost(trip) * 2","trip.get_cost * 2"],"key":0,"answer":"trip.get_cost() * 2","unit":"","hint":"What do the parentheses do after a method name?","explanation":"Calling the bound method with () supplies trip as self automatically. Its integer result can then be multiplied.","tips":[null,"Calling through trip already supplies the instance. Passing trip again gives an extra argument.","Without parentheses, the expression refers to the method itself. No integer has been produced."],"check":{"prompt":"A Python object box has a method weight(self) that returns 6. Which expression gives the number 6?","options":["box.weight","box.weight()"],"key":1,"why":"The parentheses run the method. The bare name refers to a bound method."}},{"prompt":"Inside a class, a constructor sets self.__code = 7. A getter later runs return self.__code. What does the double underscore do here in Python?","format":"choice","options":["Python makes the value read-only after construction.","Python rewrites the attribute name using the class name.","Python shares the attribute across every instance."],"key":1,"answer":"Python rewrites the attribute name using the class name.","unit":"","hint":"Consider how Python distinguishes similarly named attributes in a subclass.","explanation":"Python applies name mangling. A method in the same class can still read or change that attribute on its own instance.","tips":["A method inside the class can assign a new value to this attribute after construction.",null,"An assignment through self stores data on that instance. The underscores change how the name is stored."],"check":{"prompt":"In Python, a class sets self.__count = 0. Can a method in the same class later run self.__count = 1?","options":["No","Yes"],"key":1,"why":"Python rewrites both occurrences of __count the same way, so the method can update the existing attribute."}},{"prompt":"An object named timer stores 9 seconds. Its get_seconds() method prints 9 and then ends without a return statement. What is stored in result after this line?\nresult = timer.get_seconds()","format":"choice","options":["9","None","The string \"9\""],"key":1,"answer":"None","unit":"","hint":"Follow the value assigned to result separately from the screen output.","explanation":"The console shows 9. A Python method that reaches its end without an explicit return value gives the caller None.","tips":["The 9 is visible on screen. Assignment takes the method’s return value.",null,"Displaying digits does not return a string. That would require an explicit return of text."],"check":{"prompt":"In Python, job.run() prints \"OK\" and then runs return 8. What does x hold after x = job.run()?","options":["8","\"OK\""],"key":0,"why":"The print goes to the screen. The value after return goes into x."}}]},{"name":"Validated setters","items":[{"prompt":"A volume setter receives an integer value. Which Python condition accepts every integer from 0 to 10 inclusive and rejects all others?","format":"choice","options":["value >= 0 or value <= 10","0 < value < 10","0 <= value <= 10"],"key":2,"answer":"0 <= value <= 10","unit":"","hint":"Try the two boundaries and a value just outside the range.","explanation":"The chained comparison checks both inclusive bounds. The strict test excludes the endpoints and the or test even accepts 11.","tips":["Try 12. It passes the lower bound, so or accepts it even though it is too high.","Both comparisons are strict. A valid minimum or maximum volume fails the test.",null],"check":{"prompt":"A Python setter accepts integers from 2 through 6 inclusive. Which test accepts both endpoints and rejects 7?","options":["2 < n < 6","2 <= n <= 6"],"key":1,"why":"Each <= allows equality at its boundary. The upper bound still rejects 7."}},{"prompt":"A seat setter accepts integers 1 to 8. It returns False on rejection and keeps the previous seat. Starting at 2, set_seat(6) runs, then set_seat(9). What remains stored?","format":"choice","options":["2","6","9"],"key":1,"answer":"6","unit":"","hint":"Write the stored seat after each call, even if a call fails.","explanation":"The first call saves 6. The second rejects 9, so the most recently accepted seat survives.","tips":["The first valid call replaced the starting seat. Rejecting a later call keeps that newer seat.",null,"The second input exceeds the seat limit. A rejected request leaves the stored seat alone."],"check":{"prompt":"A setter accepts pins 1 to 4 and ignores other inputs. It starts at 1. After requests for 3 and then 0, which pin is stored?","options":["3","1"],"key":0,"why":"The valid request changes the pin to 3. Ignoring 0 preserves that change."}},{"prompt":"A setter must leave the previous fan speed untouched when a value is invalid. Which order achieves this without saving a backup?","format":"choice","options":["Reset to zero, then test and assign if valid.","Test the input, then assign only if valid.","Assign first, then return False if invalid."],"key":1,"answer":"Test the input, then assign only if valid.","unit":"","hint":"At what point could the previous value be lost?","explanation":"Validation before assignment keeps the old speed available on failure. Returning False cannot undo an earlier assignment.","tips":["Resetting first destroys the previous speed, even when the proposed replacement fails the test.",null,"Returning False reports a failure. It does not undo a write that already happened."],"check":{"prompt":"A lamp holds brightness 6. A setter writes 12, notices it exceeds 10 and returns False without another write. What is stored?","options":["6","12"],"key":1,"why":"The write already happened. Keeping 6 would require a check before the write or an explicit restore."}},{"prompt":"A setter should accept integers 1 to 5 inclusive. Its test is 1 <= n < 5. Which single input exposes the error?","format":"choice","options":["5","6","1"],"key":0,"answer":"5","unit":"","hint":"Find a value where the written condition and the specification disagree.","explanation":"The upper bound excludes 5 even though the specification accepts it. Both versions accept 1 and reject 6.","tips":[null,"This value is above the permitted maximum. Rejecting it is the expected behaviour.","The test includes its lower bound. This input passes both the test and the specification."],"check":{"prompt":"A setter should accept integers 3 to 9 inclusive. Its code tests 3 < x <= 9. Which input reveals the fault?","options":["3","9"],"key":0,"why":"The strict lower comparison rejects 3. The upper comparison accepts 9 as required."}}]}],"cards":[{"front":"In a Python initialiser, how does self help two objects keep different scores?","back":"self refers to the current instance. Each call can store its starting score in that instance’s self.score."},{"front":"A caller needs to calculate a total using a getter. Why does the getter need to return the number?","back":"return passes the value to the caller. A method that only prints and reaches its end returns None."},{"front":"A setter must reject an invalid update without changing state. When should it assign the new value?","back":"Check the input first. Assign only on the successful path and preserve the previous value on failure."},{"front":"If b = a and a refers to an object, how many new objects does the assignment create?","back":"Zero. The two names refer to the same object, so a change through one name can be seen through the other."}]},{"name":"Declarative programming","skills":[{"name":"Predicates and facts","items":[{"prompt":"Which word names the predicate in this fact?\nplays(aria, flute).","format":"choice","options":["aria","plays","flute"],"key":1,"answer":"plays","unit":"","hint":"Find the word that names the relationship between the two arguments.","explanation":"plays names the relationship. The first argument identifies the musician and the second identifies the instrument.","tips":["The first argument names the person taking part in the relationship.",null,"The second argument names an instrument. Look outside the parentheses for the relationship name."],"check":{"prompt":"Consider the fact carries(bus, parcels). Which word is the predicate?","options":["bus","carries"],"key":1,"why":"The word before the parentheses names the relationship between the bus and the parcels."}},{"prompt":"This fact records an event, a lane and a day. How many arguments does race have?\nrace(swim, lane2, sat).","format":"choice","options":["3","4","2"],"key":0,"answer":"3","unit":"","hint":"Count the terms inside the parentheses.","explanation":"The three arguments are swim, lane2 and sat. The predicate name sits outside the argument list.","tips":[null,"The name race identifies the predicate. Count only the terms between its parentheses.","Two commas separate the arguments. There is also a term before the first comma."],"check":{"prompt":"Consider the fact visits(lee, zoo). How many arguments does visits have?","options":["3","2"],"key":1,"why":"The two terms in the list are lee and zoo. The name visits labels the predicate."}},{"prompt":"route(From, To) describes a one-way trip. Lowercase names are constants and uppercase initials mark variables. Which fact records a trip from pier to park?","format":"choice","options":["route(Pier, Park).","route(pier, park).","route(park, pier)."],"key":1,"answer":"route(pier, park).","unit":"","hint":"Check the direction and whether both places are named constants.","explanation":"The first argument gives the starting place. Lowercase pier and park specify the two places in the intended order.","tips":["Uppercase initials turn the two place names into variables, leaving both places unspecified.",null,"Putting park first makes it the starting place and reverses the trip."],"check":{"prompt":"In lends(Owner, Item), lowercase names are constants. Which fact says that jo lends a drum?","options":["lends(jo, drum).","lends(drum, jo)."],"key":0,"why":"The owner goes first, followed by the item being lent."}},{"prompt":"In the goal wears(Player, blue), uppercase initials mark variables and lowercase names denote predicates or constants. Which argument can be bound to different values?","format":"choice","options":["blue","wears","Player"],"key":2,"answer":"Player","unit":"","hint":"Separate the predicate from its arguments, then look at the first letters.","explanation":"Player is a variable that can match different players. The colour blue is fixed, and wears is the predicate name.","tips":["The lowercase colour stays fixed during the search. Only matches for that colour succeed.","The word before the parentheses names the relationship. Both arguments are inside the parentheses.",null],"check":{"prompt":"Uppercase initials mark variables. In borrows(mia, Book), which argument can take a new value for each match?","options":["Book","mia"],"key":0,"why":"Book can match different items while the lowercase name mia keeps the borrower fixed."}}]},{"name":"Rules and clauses","items":[{"prompt":"Which line is a rule that derives a conclusion from a condition?\n1  swims(fern).\n2  fast(fern).\n3  races(P) IF swims(P) AND fast(P).","format":"choice","options":["Line 1","Line 3","Line 2"],"key":1,"answer":"Line 3","unit":"","hint":"Look for a conclusion that needs other goals to succeed.","explanation":"Line 3 derives races(P) when both conditions hold. Lines 1 and 2 each state a fact directly.","tips":["This line states that fern swims. It contains no condition to test.",null,"This line directly asserts a property of fern. Using it in another clause does not turn it into a rule."],"check":{"prompt":"Which clause makes entry depend on a condition?","options":["enters(X) IF invited(X).","invited(zoe)."],"key":0,"why":"The IF clause requires an invitation before entry can be inferred. The other clause simply records an invitation."}},{"prompt":"How many clauses are in this knowledge base?\nsunny(mon).\nwarm(mon).\npicnic(D) IF sunny(D) AND warm(D).","format":"choice","options":["2","3","4"],"key":1,"answer":"3","unit":"","hint":"Count each complete fact or rule once.","explanation":"There are two facts and one rule. The two conditions joined by AND belong to the same rule.","tips":["Counting only the two facts leaves out the complete rule, which also counts once.",null,"The AND separates tests within a single rule. It does not end a clause."],"check":{"prompt":"How many clauses are in this knowledge base?\nopen(shop).\nbusy(X) IF open(X) AND sale(X).","options":["2","3"],"key":0,"why":"There is one fact and one rule. Both conditions after IF belong to the same rule."}},{"prompt":"In this rule, which part is the head, the conclusion to be proved?\nusable(X) IF charged(X) AND paired(X).","format":"choice","options":["charged(X)","charged(X) AND paired(X)","usable(X)"],"key":2,"answer":"usable(X)","unit":"","hint":"Which predicate could a new query ask this rule to prove?","explanation":"The head is usable(X). The body after IF gives the conditions that must succeed for the same X.","tips":["This is a condition checked first in the body. The head states what that check helps prove.","Together these are the two conditions that must hold. They form the body of the rule.",null],"check":{"prompt":"Consider the rule grows(P) IF watered(P). Which part is the head?","options":["watered(P)","grows(P)"],"key":1,"why":"The head is the conclusion before IF. This rule uses watered(P) as the condition."}},{"prompt":"A rehearsal needs the hall and the band free on the same day. D and E are variables. Which body completes this rule?\nrehearse(D) IF ...","format":"choice","options":["hallFree(D) AND bandFree(D)","hallFree(E) AND bandFree(D)","hallFree(D) AND bandFree(E)"],"key":0,"answer":"hallFree(D) AND bandFree(D)","unit":"","hint":"Which symbol must carry the same day through both tests?","explanation":"Using D in both conditions ties each test to the day in the head. E could match a different day.","tips":[null,"The band is tied to the rehearsal day, but the hall could be free on a different day E.","The hall is tied to the rehearsal day, but the band could be free on a different day E."],"check":{"prompt":"A rider needs a helmet and a bike. R and S are variables. Which body makes both checks apply to the same rider R?","options":["helmet(R) AND bike(S)","helmet(R) AND bike(R)"],"key":1,"why":"Repeating R carries the same rider through both checks. S could be a different person."}}]},{"name":"Goals and matches","items":[{"prompt":"team(Person, Colour) gives a person’s team. Uppercase initials mark variables. Which goal finds all people on team gold?","format":"choice","options":["team(gold, P)","team(P, gold)","team(P, C)"],"key":1,"answer":"team(P, gold)","unit":"","hint":"Put the unknown in the person position and keep the colour fixed.","explanation":"P can match each person with gold as the second argument. Two variables would also accept other colours.","tips":["Gold is fixed in the person position. This asks which team a person called gold belongs to.",null,"Leaving the colour variable lets people from any team match."],"check":{"prompt":"In lives(Person, Town), uppercase initials mark variables. Which goal finds the town where sam lives?","options":["lives(T, sam)","lives(sam, T)"],"key":1,"why":"The first argument fixes the person. The variable in the second position matches that person’s town."}},{"prompt":"Try the facts from top to bottom. What values of the variable X match the goal stop(X, north), in order?\nstop(oak, north).\nstop(elm, south).\nstop(ash, north).","format":"choice","options":["oak, ash","ash, oak","oak, elm, ash"],"key":0,"answer":"oak, ash","unit":"","hint":"Keep the second argument fixed for every candidate.","explanation":"The first and third facts end in north. The middle fact ends in south, so elm is skipped.","tips":[null,"These are the matching places in reverse order. Follow the order in which the facts are tried.","The elm fact has south in the fixed position. A match must satisfy the direction as well as X."],"check":{"prompt":"Try the facts top to bottom. Which value of X first matches sells(X, tea)?\nsells(bo, rice).\nsells(ivy, tea).\nsells(max, tea).","options":["max","ivy"],"key":1,"why":"Skip the rice fact. Both remaining facts match, and the one for ivy comes first."}},{"prompt":"Only these facts are available. Which value of X makes launch(X) succeed?\nready(red).\nready(blue).\nsafe(blue).\nlaunch(X) IF ready(X) AND safe(X).","format":"choice","options":["red only","red and blue","blue only"],"key":2,"answer":"blue only","unit":"","hint":"Test the same candidate against both conditions.","explanation":"Both colours are ready, but only blue has a matching safe fact. The rule needs both predicates to succeed.","tips":["Red passes the ready check. The rule also needs a safe fact for that same colour.","Each proposed colour needs both facts. There is no safe fact for red.",null],"check":{"prompt":"Who can be admitted using only these clauses?\npaid(lee).\npaid(kim).\npresent(kim).\nadmit(X) IF paid(X) AND present(X).","options":["kim only","lee and kim"],"key":0,"why":"Kim appears in both sets of facts. Lee has paid but has no matching present fact."}},{"prompt":"X is a variable. Which fact matches the goal pair(X, X)?\n1  pair(red, blue).\n2  pair(blue, red).\n3  pair(green, green).","format":"choice","options":["Facts 1 and 2 only","Fact 3 only","All three facts"],"key":1,"answer":"Fact 3 only","unit":"","hint":"After the first occurrence of X is bound, what must the second one match?","explanation":"A repeated variable must have one consistent value in the goal. Only the third fact puts the same colour in both positions.","tips":["Reversing two unequal colours still leaves them unequal. Test each fact separately.",null,"Treating the two positions as independent would require different variables."],"check":{"prompt":"The only fact is seats(aisle, window). Does the goal seats(Y, Y) succeed if Y is a variable?","options":["No","Yes"],"key":0,"why":"The first position binds Y to aisle. The second position would then have to contain aisle as well."}}]}],"cards":[{"front":"What information does the notation sails/2 give about a predicate?","back":"The predicate name is sails and it takes two arguments. The argument count is called its arity."},{"front":"How do facts and rules both count as clauses?","back":"A fact states a relationship directly. A rule states a conclusion with conditions. Each complete fact or rule is one clause."},{"front":"After finding one match for a goal, how can a logic program look for another?","back":"It can backtrack to a choice point, undo the relevant bindings and try another matching fact or rule."},{"front":"Why repeat the same variable in two conditions joined by AND?","back":"Both conditions must succeed with the same value for that variable. Different variables could match different values."}]},{"name":"Assembly language","skills":[{"name":"Addressing modes","items":[{"prompt":"M[8] = 3. LDM #n loads the literal n into the accumulator (ACC). What is in ACC after LDM #8?","format":"choice","options":["3","8","11"],"key":1,"answer":"8","unit":"","hint":"Does the operand specify the value itself or a memory location?","explanation":"Immediate addressing supplies the value 8 in the instruction. This load makes no read from memory address 8.","tips":["That value comes from a memory lookup. The # sign marks a literal in the instruction.",null,"Adding the address and its contents would require arithmetic. This instruction only loads a value."],"check":{"prompt":"Address 5 holds 9. LDM #n loads the literal n into the accumulator. What does LDM #5 load?","options":["5","9"],"key":0,"why":"The # sign supplies the number directly. The contents of address 5 are irrelevant."}},{"prompt":"M[a] is the value at address a. LDD a loads M[a] into the accumulator (ACC). If M[20] = 7 and M[7] = 4, what is ACC after LDD 20?","format":"choice","options":["20","7","4"],"key":1,"answer":"7","unit":"","hint":"Direct addressing uses one data lookup.","explanation":"The operand names address 20, which holds 7. Looking up the contents of address 7 would add a second lookup.","tips":["The operand specifies where to read. The accumulator receives the contents of that location.",null,"This result follows a second address. A direct load stops after one memory read."],"check":{"prompt":"Address 12 holds 6 and address 6 holds 1. LDD a reads the value at address a. What does LDD 12 load?","options":["1","6"],"key":1,"why":"One read of address 12 returns 6. No instruction asks for the contents of address 6."}},{"prompt":"LDX a reads memory at a + IX, where IX is the index register. If IX = 2 and address 42 holds 9, which address does LDX 40 read?","format":"choice","options":["42","40","9"],"key":0,"answer":"42","unit":"","hint":"Find the location before considering what it contains.","explanation":"The effective address is 40 + 2 = 42. The value 9 is the data stored at that location.","tips":[null,"The base address alone would select the first entry. Include the offset held in IX.","That is the data found in memory. The question asks for the address used to find it."],"check":{"prompt":"LDX a reads from address a + IX, where IX is the index register. With IX = 3, which address does LDX 10 read?","options":["13","10"],"key":0,"why":"Start at 10 and move three locations forward. The load reads address 13."}},{"prompt":"A table begins at address 60 and IX holds an offset. Which instruction loads the table entry at address 60 + IX for any offset? LDM loads a literal, LDD uses a fixed address and LDX adds IX.","format":"choice","options":["LDD 60","LDM #60","LDX 60"],"key":2,"answer":"LDX 60","unit":"","hint":"Which instruction changes the address it reads when IX changes?","explanation":"Indexed addressing adds IX to the base address. A fixed address would always select the first entry.","tips":["A fixed load stays on the first entry even after IX changes.","Loading a literal supplies the table’s base number without reading an entry.",null],"check":{"prompt":"LDX a reads address a + IX and LDD a reads address a. Which instruction always reads address 25 even when IX changes?","options":["LDX 25","LDD 25"],"key":1,"why":"Direct addressing uses the given address every time. An indexed load moves when the index changes."}}]},{"name":"Tracing registers","items":[{"prompt":"LDR #n sets the index register IX to n. INC IX adds 1 to IX. LDX a loads the accumulator (ACC) from address a + IX. Addresses 30, 31 and 32 hold 6, 4 and 8. What is the final ACC?\nLDR #1\nINC IX\nLDX 30","format":"choice","options":["4","6","8"],"key":2,"answer":"8","unit":"","hint":"Update IX before choosing the address for the load.","explanation":"IX starts at 1 and becomes 2. The load reads address 32, so ACC receives 8.","tips":["That value is at the location selected before the increment. Update IX before loading.","That is the first entry. Selecting it would require an offset of zero.",null],"check":{"prompt":"IX starts at 2. INC IX adds one. LDX 20 reads address 20 + IX. After INC IX, which address does LDX 20 read?","options":["23","22"],"key":0,"why":"The increment changes IX to 3 before the load, giving address 20 + 3."}},{"prompt":"The accumulator (ACC) starts at 6. CMP #n compares ACC with n and leaves ACC unchanged. What is in ACC immediately after CMP #4?","format":"choice","options":["6","2","4"],"key":0,"answer":"6","unit":"","hint":"A comparison can affect a later jump. Does it assign a new value to ACC?","explanation":"The comparison records that the values differ. ACC keeps its original value of 6.","tips":[null,"This is the difference between the operands. CMP does not store a subtraction result in ACC.","The operand is the value being compared against. CMP does not copy it into the accumulator."],"check":{"prompt":"The accumulator holds 7. CMP #2 compares it with 2 without changing it. ADD #1 then adds one. What does the accumulator hold now?","options":["8","3"],"key":0,"why":"The comparison leaves 7 in place. The addition increases it to 8."}},{"prompt":"The accumulator (ACC) holds 5. STO a copies ACC to address a. SUB #n subtracts n from ACC. What value ends up at address 70?\nSTO 70\nSUB #2","format":"choice","options":["2","5","3"],"key":1,"answer":"5","unit":"","hint":"Check when the program writes to memory.","explanation":"STO saves 5. The subtraction later changes ACC to 3, with no second store to address 70.","tips":["The 2 tells SUB how much to subtract. It is never written to memory.",null,"This is the later accumulator value. Memory changes only when a store writes to it."],"check":{"prompt":"The accumulator holds 8. SUB #1 subtracts one, then STO 12 copies the result to address 12. What is stored there?","options":["8","7"],"key":1,"why":"The subtraction runs before the store, so the store copies the updated value."}},{"prompt":"The accumulator (ACC) starts at 2 and address 10 holds 3. ADD a adds the value at a to ACC. STO a copies ACC to a. What is the final ACC?\nADD 10\nSTO 10\nADD 10","format":"choice","options":["5","8","10"],"key":2,"answer":"10","unit":"","hint":"Track address 10 as well as ACC after each line.","explanation":"The first addition gives 5. STO replaces the 3 in memory with 5. The second addition then gives 5 + 5 = 10.","tips":["This is the running total after the first addition. One more addition executes after the store.","This uses the original memory value twice. The intervening store replaces it before the second addition.",null],"check":{"prompt":"The accumulator holds 4. STO 9 copies it to address 9, then ADD 9 adds the value at that address. What is the final accumulator value?","options":["4","8"],"key":1,"why":"The store leaves 4 in the accumulator and puts a copy in memory. The addition combines the two values."}}]},{"name":"Branches and updates","items":[{"prompt":"The accumulator (ACC) holds 3. CMP #n tests ACC = n. JPE jumps if equal, JMP always jumps and END stops. Which label is reached?\nCMP #4\nJPE HIT\nJMP MISS\nHIT: END\nMISS: END","format":"choice","options":["HIT then MISS","MISS only","HIT only"],"key":1,"answer":"MISS only","unit":"","hint":"If the equality test fails, execution continues on the next line.","explanation":"The comparison fails because 3 differs from 4. JPE falls through to JMP MISS, where END stops execution.","tips":["Each label contains END. Reaching either label stops execution before the other can run.",null,"A jump to HIT requires equality. The accumulator and the comparison value differ."],"check":{"prompt":"The accumulator holds 5. CMP #5 tests equality, JPE jumps if equal and JMP always jumps. Which label is reached first?\nCMP #5\nJPE OPEN\nJMP WAIT","options":["WAIT","OPEN"],"key":1,"why":"The comparison succeeds, so the conditional jump skips the jump to WAIT."}},{"prompt":"CMP #0 tests whether the accumulator is zero. JPE jumps if equal and JMP always jumps. Which line branches to STOP only when the comparison succeeds?","format":"choice","options":["JPE STOP","JMP STOP","CMP #0"],"key":0,"answer":"JPE STOP","unit":"","hint":"Separate the comparison from the instruction that acts on its result.","explanation":"JPE uses the equality result to choose whether to jump. JMP would go to STOP regardless of the result.","tips":[null,"This unconditional jump would also run when the comparison failed.","The comparison records a result. It does not transfer control to a label."],"check":{"prompt":"A comparison found unequal values. JPE jumps if equal and JMP always jumps. Which instruction would still jump to EXIT?","options":["JMP EXIT","JPE EXIT"],"key":0,"why":"JMP transfers control regardless of the result. JPE would continue with the next instruction."}},{"prompt":"Address 50 holds a score. LDD a loads from address a, ADD #n adds n to the accumulator and STO a writes it back. Which line completes an increase of one in memory?\nLDD 50\nADD #1\n...","format":"choice","options":["STO 50","STO 1","LDD 50"],"key":0,"answer":"STO 50","unit":"","hint":"Where must the updated score be saved?","explanation":"The addition changes the accumulator. STO 50 copies that updated value into the original score location.","tips":[null,"The operand of STO specifies a destination address. The amount added does not set that address.","A second load would overwrite the updated accumulator with the old score still in memory."],"check":{"prompt":"An updated stock count is in the accumulator. Stock is held at address 18. STO a writes to address a and LDD a reads from it. Which line saves the update?","options":["LDD 18","STO 18"],"key":1,"why":"STO copies the updated count into memory. LDD would replace it with the previous count."}},{"prompt":"The accumulator (ACC) starts at 2. SUB #1 reduces ACC by one. CMP #0 tests for zero without changing ACC. JPE jumps if equal, JMP always jumps and END stops. How many times does SUB run?\nAGAIN: SUB #1\nCMP #0\nJPE DONE\nJMP AGAIN\nDONE: END","format":"choice","options":["1","3","2"],"key":2,"answer":"2","unit":"","hint":"Check the value after each subtraction before deciding whether to repeat.","explanation":"The first pass leaves 1, so execution jumps back. The second leaves 0 and takes the exit before a third subtraction.","tips":["After one subtraction the accumulator is still positive. The conditional exit is skipped.","Once the comparison detects zero the exit jump skips the jump back to AGAIN.",null],"check":{"prompt":"A loop starts with 4 in the accumulator. Each pass subtracts 1, then exits if the result is zero. How many jumps back to the start occur?","options":["3","4"],"key":0,"why":"Results 3, 2 and 1 cause jumps back. The fourth subtraction gives zero and exits immediately."}}]}],"cards":[{"front":"How do immediate and direct addressing differ?","back":"An immediate operand gives the value itself. A direct operand gives the address where the value is stored."},{"front":"Why record both IX and ACC when tracing an indexed load?","back":"IX selects an offset from the base address. ACC receives the data from the resulting address. They can hold quite different numbers."},{"front":"What happens when JPE follows a comparison that found unequal values?","back":"The jump is skipped and the next instruction runs. An unconditional JMP would always transfer control."},{"front":"What is the effective address for LDX 80 if the index register IX holds 3?","back":"83. Indexed addressing adds the offset in IX to the base address before reading the data."}]}]);

;
'use strict';

// The caller owns the Shanghai calendar day, attempt counters and persistence.
// Only an actual miss starts a schedule. Existing progress cannot imply a miss.
((root) => {
  const intervals = [1, 3, 7];
  const natural = n => Number.isSafeInteger(n) && n >= 0;
  // Keep the old strides, even though each additional topic only has three
  // skills. Slot 4*i+3 is reserved and must never acquire a review.
  const firstSkills = Array.from({length:24},(_,i)=>i);
  function extension(length) {
    const topics = Array.from({length},(_,i)=>i+6);
    return Object.freeze({
      paper3:length>=15,
      skills:Object.freeze(topics.flatMap(i=>[4*i,4*i+1,4*i+2])),
      cards:Object.freeze(topics.flatMap(i=>[10*i,10*i+1,10*i+2,10*i+3])),
      complete:passed=>topics.some(i=>[0,1,2].every(j=>passed?.[4*i+j]===true)),
    });
  }
  // The bank can load after this module. Only known releases have stable IDs.
  const banks = new Map([9,15,18].map(n=>[n,extension(n)]));
  const networks = () => banks.get(root.GuestNetworks?.topics?.length) ?? null;
  const skillIds = () => firstSkills.concat(networks()?.skills ?? []);
  const skill = id => natural(id) && (id<24 || networks()?.skills.includes(id));
  const size = id => id>=24 ? 4 : id===0 || id===16 ? 9 : 16;
  const variant = (id,index) => natural(index) && index<size(id);
  const map = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const verified = row => natural(row?.independent) && row.independent <= row.stage ? row.independent : undefined;

  function entry(state, id) {
    const rows = state?.reviews;
    if (!map(rows) || !Object.hasOwn(rows, id)) return null;
    const row = rows[id];
    if (!map(row) || !natural(row.stage) || row.stage > intervals.length ||
        !variant(id,row.lastItem) || !variant(id,row.sourceItem) || !natural(row.day)) return null;
    const due = row.stage === intervals.length ? null : row.day + (row.assisted === true ? 1 : intervals[row.stage]);
    return due === row.due ? row : null;
  }

  // Least recent first. Keep only public variant indices. Older rows know
  // only the last review and the original miss, which is never a new test.
  function rotation(id, row) {
    if (!skill(id) || !map(row) || !variant(id,row.lastItem) || !variant(id,row.sourceItem)) return [];
    const list = Array.isArray(row.used) && row.used.length < size(id) ? row.used : [];
    const used = new Set(list.filter(i=>variant(id,i) && i!==row.sourceItem && i!==row.lastItem));
    if (row.lastItem!==row.sourceItem) used.add(row.lastItem);
    return [...used];
  }

  // An omitted hint flag is unknown on older clients. Only explicit false
  // gives evidence of an independent pass. Never infer it from the stage.
  function record(state, id, itemIndex, day, correct, scheduled = false, assisted) {
    if (!map(state) || !skill(id) || !variant(id,itemIndex) || !natural(day) ||
        typeof correct !== 'boolean' || typeof scheduled !== 'boolean' ||
        (assisted !== undefined && typeof assisted !== 'boolean')) return false;
    const prior = entry(state, id);
    if (prior && prior.day > day) return false;
    if (scheduled) {
      // Includes duplicate submissions and a paused review superseded by a new miss.
      if (!prior || prior.due === null || prior.due > day) return false;
    } else if (correct) {
      return false;
    }

    // A correct answer with help keeps earlier passes. Move to a fresh
    // variant tomorrow, even if the current interval is three or seven days.
    const helped = correct && assisted === true;
    const stage = correct ? prior.stage + Number(!helped) : 0;
    const due = stage === intervals.length ? null : day + (helped ? 1 : intervals[stage]);
    if (due !== null && !natural(due)) return false;
    if (!map(state.reviews)) state.reviews = {};
    const next = {
      day, stage, due, lastItem: itemIndex,
      sourceItem: scheduled ? prior.sourceItem : itemIndex,
    };
    if (scheduled) {
      const used = rotation(id, prior).filter(i=>i!==itemIndex);
      if (itemIndex!==next.sourceItem) used.push(itemIndex);
      if (used.length) next.used = used;
    }
    if (helped) next.assisted = true;
    const passed = verified(prior);
    if (assisted !== undefined || passed !== undefined) {
      next.independent = correct ? (passed ?? 0) + Number(assisted === false) : 0;
    }
    state.reviews[id] = next;
    return true;
  }

  function queue(state, day) {
    const rows = [];
    if (!natural(day)) return rows;
    for (const id of skillIds()) {
      const row = entry(state, id);
      if (!row) continue;
      const {due, stage, lastItem} = row;
      const status = due === null ? 'kept' : due <= day ? 'due' : 'waiting';
      const item = {id, due, stage, lastItem, status};
      if (row.assisted === true && due !== null) item.assisted = true;
      if (verified(row) !== undefined) item.independent = row.independent;
      rows.push(item);
    }
    return rows.sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity) || a.id - b.id);
  }

  // A skill is a particular operation within a topic, not the whole topic.
  // Store only distinct variant numbers, never responses or a derived grade.
  const target = 3;
  function wins(state, id) {
    if (!skill(id)) return [];
    const ids = state?.skillWins?.[id];
    if (ids !== undefined) {
      return Array.isArray(ids) && ids.length<=target && new Set(ids).size===ids.length &&
        ids.every(i=>variant(id,i)) ? ids.slice() : [];
    }
    // A legacy check-in, pass flag or visit count cannot prove mastery.
    // Only take a legacy rotation when every distinct item is accounted
    // for by an independently passed stage, with no extra assisted tries.
    const review = entry(state,id);
    const passed = verified(review);
    const used = passed ? rotation(id,review) : [];
    return used.length===passed ? used : [];
  }
  const mastered = (state,id) => wins(state,id).length===target;

  function assess(state,id,index,correct,assisted) {
    if (!map(state) || !skill(id) || !variant(id,index) || typeof correct!=='boolean') return;
    const prior = wins(state,id);
    if (correct && (assisted!==false || prior.includes(index) || prior.length===target)) return;
    if (!map(state.skillWins)) state.skillWins = {};
    state.skillWins[id] = correct ? prior.concat(index) : [];
  }

  // Keep the chapter's rotation as the tie-break. Spread practice across
  // topics and prefer less attempted skills before another numerical variant.
  function mix(state,cycle,day,reserved=[],skip) {
    const ids = reserved.slice();
    const log=state.logs?.[day-1];
    const yesterday = new Set(Array.isArray(log) ? log.map(r=>r?.id) : []);
    const pool = [...new Set(cycle)].filter(id=>skill(id) && id!==skip && !ids.includes(id) && !mastered(state,id));
    const attempts = id=>natural(state.tries?.[id]) ? state.tries[id] : 0;
    const repeated = id=>ids.some(n=>Math.floor(n/4)===Math.floor(id/4));
    while (pool.length && ids.length<3) {
      pool.sort((a,b)=>repeated(a)-repeated(b) || yesterday.has(a)-yesterday.has(b) || attempts(a)-attempts(b));
      ids.push(pool.shift());
    }
    return ids;
  }

  function pick(state, id, day, count) {
    if (!skill(id) || !natural(day) || !natural(count) || !count || count>size(id)) return null;
    const row = entry(state, id);
    const tries = state?.tries?.[id];
    let choices = Array.from({length:count},(_,i)=>i);
    // Last review, source and optional practice are separate exclusions.
    // For a restricted set keep at least one choice, in that priority order.
    for (const skip of [row?.lastItem, row?.sourceItem, state?.recent?.[id]]) {
      if (choices.length>1) choices = choices.filter(i=>i!==skip);
    }
    // Rotation tracks the full skill bank. Try all eligible variants once
    // before reusing the oldest, including after a hint or a failed review.
    if (row && count===size(id)) {
      const used = rotation(id, row);
      const fresh = choices.filter(i=>!used.includes(i));
      if (!fresh.length) return used.find(i=>choices.includes(i));
      choices = fresh;
    }
    const passed = wins(state,id);
    const untested = choices.filter(i=>!passed.includes(i));
    if (untested.length) choices = untested;
    return choices[(day + id + (natural(tries) ? tries : 0)) % choices.length];
  }

  // Keep one reference per missed question, independent of the schedule.
  // This also covers extra practice. No free text goes into the book.
  function remember(state, id, index, correct, origin, repair) {
    if (!map(state) || !skill(id) || !variant(id,index) ||
        typeof correct !== 'boolean' || ![1, 2, 4, 8].includes(origin)) return;
    const saved = state.skillMisses?.[id];
    const previous = Array.isArray(saved) ? saved : [];
    const before = previous.find(m => m?.index === index);
    if (correct && !before) return;
    if (!map(state.skillMisses)) state.skillMisses = {};
    const via = (before?.via || 0) | (correct ? 0 : origin);
    const row = {index, via, corrected: correct};
    // Keep only a closed coaching code for the latest actual miss. An
    // unrecognised new miss clears the previous advice for this variant.
    const code = correct ? before?.repair : repair;
    if (id<24 && root.RepairCoach?.valid(id,index,code)) row.repair = code;
    const others = previous.filter(m => m?.index !== index);
    state.skillMisses[id] = correct ? others.concat(row) : [row, ...others];
  }

  function book(state, day) {
    const rows = queue(state, day);
    for (const id of skillIds()) {
      const history = state.skillMisses?.[id];
      if (!Array.isArray(history) || !history.length) continue;
      if (rows.some(r => r.id === id)) continue;
      const misses = history.filter(m=>variant(id,m?.index));
      if (misses.length) rows.push({id, status:'extra', corrected:misses.every(m => m.corrected===true)});
    }
    return rows;
  }

  root.GuestRecall = Object.freeze({record, queue, pick, remember, book, rotation,
    assess, wins, mastered, mix, target, get networks(){return networks();}});

  // Guest cards have stable topic * 10 + position IDs. Skill IDs overlap,
  // so a self-rating must never update the exercise queue or daily check-in.
  const cardIds = new Set([
    0, 1, 2, 3, 10, 11, 12, 13, 20, 21, 22,
    30, 31, 32, 33, 34, 40, 41, 42, 43, 50, 51, 52, 53,
  ]);
  const decks = new Map([...banks.values()].map(bank=>[bank,new Set([...cardIds,...bank.cards])]));
  const deck = () => decks.get(networks()) ?? cardIds;
  const cardIntervals = [1, 1, 3, 7, 14]; // Again, then four levels of Got it.

  function cardEntry(state, id) {
    const rows = state?.cardReviews, ratings = state?.cards;
    if (!deck().has(id) || !map(rows) || !Object.hasOwn(rows, id) ||
        !map(ratings) || !Object.hasOwn(ratings, id) || !map(rows[id])) return null;
    const {stage, day, due} = rows[id], known = ratings[id];
    // Early practice can leave less than a full interval until the due date.
    if (!natural(stage) || stage >= cardIntervals.length || known !== (stage > 0) ||
        !natural(day) || !natural(due) || due <= day || due - day > cardIntervals[stage]) return null;
    return {id, stage, due, day, known};
  }

  function rateCard(state, id, day, known) {
    if (!map(state) || !deck().has(id) || !natural(day) || typeof known !== 'boolean') return false;
    const prior = cardEntry(state, id);
    if (prior && day < prior.day) return false;
    let stage = 0;
    if (known) {
      // Only a successful recall on or after the due day earns a longer gap.
      // Recalling a missed card on the same day still schedules it for tomorrow.
      stage = prior?.known ? Math.min(prior.stage + Number(day >= prior.due), cardIntervals.length - 1) : 1;
    }
    const due = known && prior && day < prior.due ? prior.due : day + cardIntervals[stage];
    if (!natural(due)) return false;
    if (!map(state.cards)) state.cards = {};
    if (!map(state.cardReviews)) state.cardReviews = {};
    state.cards[id] = known;
    state.cardReviews[id] = {day, stage, due};
    return true;
  }

  function cardQueue(state, day) {
    const rows = [];
    if (!natural(day)) return rows;
    for (const id of deck()) {
      const row = cardEntry(state, id);
      if (row) rows.push({...row, status: row.due <= day ? 'due' : 'waiting'});
    }
    return rows.sort((a, b) => a.due - b.due || a.id - b.id);
  }

  // Keep one real card reference per study day. Previous clients retained
  // only the most recent rating on each card. A due date or an undated
  // self-rating is never evidence that the student studied on that date.
  function calendar(state, today) {
    const days = {};
    const saved = state?.goalCards;
    const valid = d => natural(d) && d >= today - 89 && d <= today;
    if (map(saved)) {
      for (const [key, id] of Object.entries(saved)) {
        if (String(+key) !== key || !valid(+key)) continue;
        const last = cardEntry(state, id);
        if (last && last.day >= +key) days[key] = id;
      }
    }
    for (const id of deck()) {
      const row = cardEntry(state, id);
      if (row && valid(row.day)) days[row.day] ??= id;
    }
    return days;
  }

  root.GuestCards = Object.freeze({record: rateCard, queue: cardQueue, entry: cardEntry, calendar});
})(typeof window === 'undefined' ? globalThis : window);

;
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

;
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

;
'use strict';

// Eight adapted fields from reviewed Chapter 1 questions. Each check applies
// only to the requested value, never the original marks or a student's working.
(() => {
  const items = [
    {
      id: 's24_13_q1_a',
      source: '9618/13 · May/June 2024 · Q1(a) · Second blank',
      topic: 'Storage units',
      prompt: 'How many bytes does a file of exactly 3 KiB contain?',
      format: 'Bytes',
      answer: '3072',
      explanation: 'One kibibyte is 1,024 bytes. Three of them give 3 × 1,024 = 3,072 bytes.',
    },
    {
      id: 'w22_13_q9_a_i',
      source: '9618/13 · October/November 2022 · Q9(a)(i)',
      topic: 'Binary to hex',
      prompt: 'Write the unsigned byte 10010011 as two hexadecimal digits.',
      format: '2 hex digits',
      answer: '93',
      explanation: 'Split the byte into 1001 and 0011. These groups give the hex digits 9 and 3, in that order.',
    },
    {
      id: 'w23_12_q3_b_ii',
      source: '9618/12 · October/November 2023 · Q3(b)(ii)',
      topic: 'Binary-coded decimal',
      prompt: 'A display stores a number as 1000 0110 0101 in BCD. What denary number does it show?',
      format: 'Denary integer',
      answer: '865',
      explanation: 'BCD stores one decimal digit per four bits. The three groups read as 8, 6 and 5.',
    },
    {
      id: 's25_12_q2_a',
      source: '9618/12 · May/June 2025 · Q2(a) · Binary column',
      topic: 'Denary to binary',
      prompt: 'Write denary 558 in a 12-bit unsigned register. Include any leading zeros.',
      format: '12 bits',
      answer: '001000101110',
      explanation: 'Use the positions for 512, 32, 8, 4 and 2. Filling all twelve places gives 0010 0010 1110.',
    },
    {
      id: 's22_11_q1_b',
      source: '9618/11 · May/June 2022 · Q1(b) · Final value',
      topic: 'Two’s complement',
      prompt: 'What eight bits represent denary −100 in two’s complement?',
      format: '8 bits',
      answer: '10011100',
      explanation: 'Start with +100 as 0110 0100. Flip every bit to get 1001 1011, then add one to get 1001 1100.',
    },
    {
      id: 's23_12_q4_b',
      source: '9618/12 · May/June 2023 · Q4(b) · Final value',
      topic: 'One’s complement',
      prompt: 'What eight bits represent denary −120 in one’s complement?',
      format: '8 bits',
      answer: '10000111',
      explanation: 'Start with +120 as 0111 1000. Flip all eight bits to get 1000 0111. For one’s complement, stop here.',
    },
    {
      id: 's26_13_q6_c',
      source: '9618/13 · May/June 2026 · Q6(c)',
      topic: 'Reading signed binary',
      prompt: 'A 12-bit register holds 0110 1011 0001 in two’s complement. Give its denary value.',
      format: 'Signed denary integer',
      answer: '1713',
      explanation: 'The sign bit is zero. The set bits contribute 1,024 + 512 + 128 + 32 + 16 + 1 = 1,713.',
    },
    {
      id: 'w25_11_q1_a_iii',
      source: '9618/11 · October/November 2025 · Q1(a)(iii) · Final value',
      topic: 'Reading signed binary',
      prompt: 'A 12-bit register holds 1111 1011 1100 in two’s complement. Give its denary value.',
      format: 'Signed denary integer',
      answer: '-68',
      explanation: 'The sign bit is one. Flip all twelve bits and add one to get 0000 0100 0100. The magnitude is 68, so the value is −68.',
    },
  ].map(Object.freeze);
  const byId = new Map(items.map(item => [item.id, item]));

  // Match the keyboard variants accepted by paper_drills.py. Avoid NFKC,
  // which would silently turn superscripts or circled digits into answers.
  function parse(id, raw, draft = false) {
    const item = byId.get(id);
    if (!item) return {error: 'Choose a question from this set.'};
    if (typeof raw !== 'string' || raw.length > 64) return {error: 'Enter up to 64 characters.'};
    const text = raw.replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
      .replace(/[−–﹣]/g, '-').replace(/[　\u00a0\u202f]/g, ' ')
      .replace(/ +/g, ' ').replace(/^ | $/g, '');
    if (!text) return draft ? {} : {error: 'Enter an answer first.'};
    if (/[^ -~]/.test(text)) return {error: 'Use one line of digits, with a minus sign if needed.'};
    const hex = item.format === '2 hex digits';
    if (hex || item.format.endsWith(' bits')) {
      const value = text.toUpperCase().replace(hex ? /^0X/ : /^0B/, '').replaceAll(' ', '');
      const width = item.answer.length;
      if (value.length > width || (!draft && value.length !== width) ||
          !(hex ? /^[0-9A-F]*$/ : /^[01]*$/).test(value)) {
        return {error: hex ? 'Enter exactly two hexadecimal digits from 0–9 or A–F.'
          : 'Enter exactly ' + width + ' bits using only 0 and 1. Keep leading zeros.'};
      }
      return {value};
    }
    const number = item.format === 'Bytes'
      ? text.replace(draft ? /(\d) ?(?:B|b|by|byt|bytes?)$/ : /(\d) ?(?:B|bytes?)$/, '$1')
      : text;
    const digits = number.replace(/[ ,]/g, '');
    // A partial thousands group can be saved, but cannot be submitted.
    const complete = /^[+-]? ?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?: \d{3})+)$/;
    if (!/^[+-]?\d{0,6}$/.test(digits) || !(draft ? /^[+-]?[\d ,]*$/ : complete).test(number)) {
      return {error: 'Enter one whole number of up to six digits. Include a minus sign if negative.'};
    }
    return {value: String(Number(digits))};
  }

  const api = Object.freeze({
    id: 'ch1-week-01',
    items: Object.freeze(items),
    safeDraft: (id, raw) => !parse(id, raw, true).error,
    validate: (id, raw) => parse(id, raw).error || '',
    normalise: (id, raw) => parse(id, raw).value ?? null,
    check(id, raw) {
      const parsed = parse(id, raw);
      return !parsed.error && parsed.value === byId.get(id).answer;
    },
  });
  if (typeof window !== 'undefined') window.WeekOne = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

;
'use strict';
// Anonymous browser profiles. A code labels a local folder. It is not a secret
// or an authentication token and is never part of a URL or a server request.
window.LocalProfiles=(()=>{
  const valid=code=>typeof code==='string'&&/^CS-[A-F0-9]{8}$/.test(code);
  const code=()=> 'CS-'+Array.from(crypto.getRandomValues(new Uint8Array(4)),
    n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
  const select=document.querySelector('#profile');
  const warning=document.querySelector('#save-warning');
  const panel=document.querySelector('#profiles');
  const list=panel.querySelector('.profile-list');
  const body=document.querySelector('#app');
  let base,identity='',expected=null,blocked=false,firstKey,available=true;
  function index(){
    const result=JSON.parse(localStorage.getItem(base+':directory'));
    if(result===null)return null;
    if(!Array.isArray(result.ids)||!result.ids.length||!result.ids.every(valid)||
      !result.ids.includes(result.current)||new Set(result.ids).size!==result.ids.length)throw Error('Invalid directory');
    return result;
  }
  function set(row){
    localStorage.setItem(base+':directory',JSON.stringify(row));
    try{sessionStorage.setItem(base+':selected',row.current);}catch{}
    load(row.current,row.ids[0]);
  }
  function load(id,first){
    identity=id;firstKey=first;
    select.textContent=id;
    select.setAttribute('aria-label','Local profile '+id+' · Switch profile');
    panel.querySelector('.active-code').textContent=id;
  }
  function storageKey(){return identity===firstKey?base:base+':'+identity;}
  function alert(text,reload=false){
    warning.replaceChildren();
    const msg=document.createElement('span');msg.textContent=text;warning.append(msg);
    if(reload){
      blocked=true;
      body.inert=true;
      document.querySelector('#clear').disabled=true;
      const b=document.createElement('button');
      b.type='button';b.textContent='Load latest';
      b.onclick=()=>location.reload();warning.append(b);
    }
    warning.hidden=false;
  }
  function open(namespace){
    base=namespace;
    try{
      let row=index();
      if(!row){
        const id=code();
        row={current:id,ids:[id]};
        set(row);
      }else{
        let previous;
        try{previous=sessionStorage.getItem(base+':selected');}catch{}
        load(row.ids.includes(previous)?previous:row.current,row.ids[0]);
      }
    }catch{
      available=false;select.disabled=true;
      select.textContent='Guest';
      alert('Browser storage unavailable. Practice is temporary. Enable local storage to submit homework.');
    }
    return available;
  }
  function read(){
    if(!available)return null;
    expected=localStorage.getItem(storageKey());
    return expected;
  }
  function conflict(){
    alert('This profile changed in another tab. Reload before editing to protect the latest work.',true);
  }
  function save(state){
    if(blocked||!available)return false;
    try{
      if(localStorage.getItem(storageKey())!==expected||!index()?.ids.includes(identity)){
        conflict();return false;
      }
      const value=JSON.stringify(state);
      localStorage.setItem(storageKey(),value);expected=value;
      warning.hidden=true;return true;
    }catch{
      alert('Changes could not be saved. Free some browser storage and retry before leaving.');
      return false;
    }
  }
  function stale(e){
    if(!available||(e.key!==null&&e.key!==storageKey()))return false;
    try{return localStorage.getItem(storageKey())!==expected;}
    catch{return true;}
  }
  function switchTo(id){
    try{
      const row=index();
      if(id===null){
        do{id=code();}while(row.ids.includes(id));
        row.ids.push(id);
      }
      if(!row.ids.includes(id))throw Error();
      row.current=id;set(row);
      // A fresh document clears input, timers and previous profile state.
      body.inert=true;body.hidden=true;
      panel.close();location.reload();
    }catch{
      panel.querySelector('.profile-note').textContent='Could not switch profiles. Please try again.';
    }
  }
  select.onclick=()=>{
    try{
      list.replaceChildren();
      for(const id of index().ids){
        const b=document.createElement('button');
        b.type='button';b.textContent=id;
        if(id===identity){b.disabled=true;b.textContent+='   ·   Current';}
        else b.onclick=()=>switchTo(id);
        list.append(b);
      }
      panel.showModal();
    }catch{alert('Could not open your profiles. Check browser storage.');}
  };
  panel.querySelector('.create-profile').onclick=()=>switchTo(null);
  panel.querySelector('.close-profiles').onclick=()=>panel.close();
  function candidates(){
    if(!available)return [];
    try{
      const options=[];
      for(const id of index().ids){
        const name=id===firstKey?base:base+':'+id;
        const raw=localStorage.getItem(name);
        if(!raw)continue;
        try{
          const state=window.CleanProfile.copy(JSON.parse(raw));
          if(!state.marks?.length&&!state.warmupMisses&&!state.reasoning&&!state.reasoningPending&&!state.labs&&!state.studio&&!state.g12Recall&&!state.networkChecks&&!state.topicRounds&&!state.days.length&&
             !Object.keys(state.tries).length&&!Object.keys(state.cards).length&&
             !Object.keys(state.sessions).length&&!state.homework?.draft&&!state.homework?.versions?.length)continue;
          options.push({id,current:id===identity,state,unchanged:()=>localStorage.getItem(name)===raw});
        }catch{} // Inconsistent local data is never uploaded.
      }
      return options;
    }catch{return [];}
  }
  return {open,read,candidates,peek:()=>localStorage.getItem(storageKey()),save,alert,stale,conflict,get id(){return identity;}};
})();

;
'use strict';

// The host owns the selected local profile, storage and export. A draft is
// separate from the immutable snapshots used by feedback and the teacher file.
window.GuestHomework = (() => {
  const limit = 100;
  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone:'Asia/Shanghai', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit', hourCycle:'h23',
  });
  const stamp = iso => date.format(new Date(iso));
  const add = (p, tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    p.append(n);
    return n;
  };

  function mount(host, ctx) {
    const week = window.WeekOne, items = week.items, count = items.length;
    const {state} = ctx;
    const target = items.findIndex(q => q.id === ctx.openItem);
    const markRef = q => ({kind:'homework',id:q.id});
    const marked = q => !!ctx.marks?.has(markRef(q));
    const deadline = Date.parse(ctx.deadline);
    const late = time => time > deadline;
    const saved = state.homework;
    let work = saved ?? {id:week.id, draft:null, versions:[]};
    let writing = false, error, saveNote;
    const latest = () => work.versions.at(-1);
    const version = () => latest()?.version || 0;
    const valid = (q, value) => typeof value === 'string' && !!value.trim() &&
      week.safeDraft(q.id, value) && !week.validate(q.id, value.trim());
    const score = v => items.filter(q => week.check(q.id, v.answers[q.id])).length;
    const copy = answers => Object.fromEntries(items.map(q => {
      const raw = answers?.[q.id];
      return [q.id, typeof raw === 'string' && week.safeDraft(q.id, raw) ? raw : ''];
    }));
    const complete = answers => items.filter(q => valid(q, answers[q.id])).length;
    const same = answers => latest() && items.every(q => answers[q.id].trim() === latest().answers[q.id]);
    const box = (p, css) => add(p, 'div', css);
    let answers = {};
    host.replaceChildren();
    const root = add(host, 'section', 'hw-week');
    root.setAttribute('aria-label','Week 1 homework');
    function live(node) {
      return !writing && ctx.state === state && host.contains(root) && root.contains(node);
    }
    function button(p, css, label, act) {
      const b = add(p, 'button', css, label);
      b.type = 'button';
      b.onclick = () => { if (live(b)) act(); };
      return b;
    }
    function markButton(host, q, after) {
      ctx.marks?.mount(host,markRef(q),{compact:true,after,
        label:'Question '+(items.indexOf(q)+1)+' · '+q.topic});
    }
    function source(parent, q, withTopic = false, after) {
      const line = box(parent,'hw-source-line');
      add(line,'span','hw-source',q.source+(withTopic?' · '+q.topic:''));
      markButton(line,q,after);
    }
    function page(label, back = ctx.home, backLabel = ctx.backLabel || (target >= 0?'Back to Saved':'Back to Today')) {
      root.replaceChildren();
      const bar = box(root,'hw-top');
      button(bar,'hw-link hw-back',backLabel,back);
      add(bar,'span','hw-profile',ctx.profile);
      window.StudyDesk?.notes(bar,ctx.profile,'Week 1 · Short answers');
      const panel = box(root,'hw-panel');
      const header = box(panel,'hw-meta');
      add(header,'strong','',label);
      const due = add(header,'span','hw-due','Due '+stamp(ctx.deadline)+' Shanghai');
      error = add(panel,'p','hw-error');
      error.setAttribute('role','alert');
      saveNote = null;
      return {panel, due};
    }
    function show(title) {
      title.tabIndex = -1;
      title.focus({preventScroll:true});
      window.scrollTo(0,0);
    }
    function persist(next) {
      if (writing || ctx.state !== state || !host.contains(root)) return false;
      const old = state.homework;
      if (old !== work && !(old == null && version() === 0 && !work.draft)) {
        error.textContent = 'Your work changed elsewhere. Reopen homework to see the latest copy.';
        return false;
      }
      writing = true;
      const present = Object.hasOwn(state,'homework');
      state.homework = next;
      let ok = false;
      try { ok = ctx.save() === true; } catch { /* Keep the last confirmed version. */ }
      writing = false;
      if (!ok) {
        if (state.homework === next) {
          if (present) state.homework = old;
          else delete state.homework;
        }
        if (saveNote) saveNote.textContent = 'Not saved';
        error.textContent = 'Could not save on this device. Keep this page open and try again.';
        return false;
      }
      work = next;
      error.textContent = '';
      if (saveNote) saveNote.textContent = ctx.account ? 'Draft saved in this tab · Auto-sync on' : 'Draft saved on this device';
      return true;
    }
    function saveDraft(index, reviewing = false) {
      const draft = {base:version(), answers:copy(answers), current:items[index].id,
        reviewing, updated:new Date().toISOString()};
      return persist({...work, draft});
    }
    function endEdit() {
      if (same(answers)) {
        if (!persist({...work, draft:null})) return;
      }
      receipt(latest());
    }
    function beginEdit() {
      const draft = work.draft;
      if (version() >= limit) return;
      answers = copy(draft?.answers || latest().answers);
      if (draft) resume(draft);
      else if (saveDraft(0)) question(0);
    }
    function resume(draft) {
      const index = Math.max(0,items.findIndex(q => q.id === draft.current));
      if (draft.reviewing) review(index);
      else question(index);
    }
    function editTitle() {
      return latest() ? 'Week 1 · Editing V'+(version()+1) : 'Week 1 · Chapter 1';
    }
    function question(index, fromReview = false) {
      const q = items[index];
      const {panel} = page(editTitle(), () => {
        if (saveNote.dataset.failed && !saveDraft(index)) {
          button(error,'hw-link hw-unsaved','Leave without saving',ctx.home);
          error.scrollIntoView({block:'nearest'});
          return;
        }
        ctx.home();
      });
      const line = box(panel,'hw-progress');
      add(line,'strong','', 'Question '+(index+1)+' of '+count);
      const goReview = () => { if (saveDraft(index,true)) review(index); };
      button(line,'hw-link hw-review','Review answers',goReview);
      const steps = box(panel,'hw-steps');
      steps.setAttribute('aria-hidden','true');
      for (const [n,item] of items.entries()) {
        add(steps,'span',n===index?'hw-active':valid(item,answers[item.id])?'hw-answered':'');
      }
      const form = add(panel,'form','hw-question');
      form.autocomplete = 'off';
      source(form,q,true,() => {
        if (marked(q)) markInvalid('');
        refreshAction();
      });
      const prompt = add(form,'h1','hw-prompt');
      prompt.id = 'hw-prompt';
      ctx.terms(prompt,q.prompt);
      const label = add(form,'label','hw-label','Your answer');
      label.htmlFor = 'hw-answer';
      const field = box(form,'hw-field');
      const input = add(field,'input');
      input.id = 'hw-answer';
      input.type = 'text';
      input.autocomplete = 'off';
      input.autocapitalize = /hex/i.test(q.format) ? 'characters' : 'off';
      input.spellcheck = false;
      input.setAttribute('autocorrect','off');
      if (!/signed|hex/i.test(q.format)) input.inputMode = 'numeric';
      input.setAttribute('aria-describedby','hw-format hw-error');
      if(/^\d+ bits$/.test(q.format))window.ExamLayout?.input(input,q.answer.length);
      input.value = answers[q.id];
      add(field,'span','',q.format).id = 'hw-format';
      const msg = add(form,'p','hw-error');
      msg.id = 'hw-error';msg.setAttribute('role','alert');
      saveNote = add(form,'p','hw-save',ctx.account?'Drafts sync with your account':work.draft?'Draft saved on this device':'Saved on this device as you type');
      saveNote.setAttribute('role','status');
      const markInvalid = text => {
        msg.textContent = text;
        if (text) input.setAttribute('aria-invalid','true');
        else input.removeAttribute('aria-invalid');
      };
      function change() {
        if (!live(input)) return false;
        const raw = input.value;
        if (!week.safeDraft(q.id,raw)) {
          input.value = answers[q.id];
          markInvalid('That entry was not added. Use the requested answer format only.');
          return false;
        }
        markInvalid('');
        answers[q.id] = raw;
        refreshAction();
        const ok = saveDraft(index);
        if (ok) delete saveNote.dataset.failed;
        else saveNote.dataset.failed = 'true';
        return ok;
      }
      input.oninput = change;
      const actions = box(form,'hw-actions');
      if (index > 0 && !fromReview) {
        button(actions,'hw-link hw-prev','Previous',() => {
          if (saveDraft(index-1)) question(index-1);
        });
      }
      const last = fromReview || index === count-1;
      const submit = add(actions,'button','primary hw-next');
      submit.type = 'submit';
      function refreshAction() {
        submit.textContent = last?'Review answers':marked(q)&&!valid(q,input.value)?'Skip for now':'Next question';
      }
      refreshAction();
      form.onsubmit = e => {
        e.preventDefault();
        if (!live(form)) return;
        if (input.value !== answers[q.id] && !change()) return;
        // Saving a question for later permits navigation, never a blank submission.
        if (!valid(q,input.value) && !marked(q)) {
          markInvalid(week.validate(q.id,input.value.trim()) || 'Enter an answer to continue.');
          input.focus();return;
        }
        if (last) goReview();
        else if (saveDraft(index+1)) question(index+1);
      };
      if (latest()) button(panel,'hw-link hw-view-current','View submitted version',() => {
        if (saveDraft(index)) endEdit();
      });
      show(prompt);
    }
    function review(index) {
      const {panel} = page(editTitle());
      const n = complete(answers);
      const heading = add(panel,'h1','hw-heading','Review answers');
      const tally = add(panel,'p','hw-count');
      tally.setAttribute('role','status');
      const refreshCount = () => {
        const saved = items.filter(marked).length;
        tally.textContent = n+' of '+count+' complete'+(saved?' · '+saved+' saved for later':'');
      };
      refreshCount();
      const list = box(panel,'hw-list');
      let missing = -1;
      for (const [i,q] of items.entries()) {
        const ok = valid(q,answers[q.id]);
        if (!ok && missing < 0) missing = i;
        const line = ctx.marks?box(list,'hw-check-item'):list;
        const b = button(line,'hw-row','',() => {
          if (saveDraft(i)) question(i,true);
        });
        b.dataset.question = q.id;
        add(b,'span','hw-num',i+1);
        add(b,'span','hw-topic',q.topic);
        add(b,'span',ok?'hw-answer':'hw-missing',ok?answers[q.id].trim():answers[q.id].trim()?'Incomplete':'Blank');
        add(b,'span','hw-change','Edit');
        if (ctx.marks) {
          const refresh = () => { line.dataset.saved = String(marked(q)); };
          refresh();
          markButton(line,q,() => { refresh(); refreshCount(); });
        }
      }
      if (missing >= 0) {
        button(panel,'primary hw-full','Continue at question '+(missing+1),() => {
          if (saveDraft(missing)) question(missing);
        });
      } else if (same(answers)) {
        add(panel,'p','hw-help','No changes since version '+version()+'. Edit an answer above to submit a new version.');
        button(panel,'primary hw-full','Return to submission',endEdit);
      } else {
        const action = latest()?'Update submission':'Submit homework';
        const note = late(Date.now())?'This version will be marked late. ':'';
        add(panel,'p','hw-help',note+(ctx.account?
          'This sends version '+(version()+1)+' to your teacher. Earlier versions stay in your history.':
          'This saves version '+(version()+1)+' on this device. Download the record afterwards and give it to your teacher.'));
        button(panel,'primary hw-full hw-submit',action,() => submit(index));
      }
      if (latest() && !same(answers)) button(panel,'hw-link hw-view-current','View submitted version',endEdit);
      show(heading);
    }
    function submit(index) {
      if (version() >= limit || work.draft?.base !== version()) {
        error.textContent = 'Could not submit this draft. Check your latest submission.';
        return;
      }
      const picked = Object.fromEntries(items.map(q => [q.id, answers[q.id].trim()]));
      if (complete(picked) !== count || same(picked)) return review(index);
      const snapshot = {version:version()+1, submitted:new Date().toISOString(), answers:picked};
      if (!persist({...work, versions:[...work.versions, snapshot], draft:null})) {
        error.scrollIntoView({block:'nearest'});
        return;
      }
      answers = {};
      receipt(snapshot);
    }
    function explanation(parent, q, raw, correct) {
      source(parent,q);
      ctx.terms(add(parent,'p','hw-original'),q.prompt);
      const pair = box(parent,'hw-comparison');
      add(pair,'span','','Your answer');
      const value=add(pair,'strong','hw-answer',raw);
      window.ExamLayout?.answer(value,q);
      if (!correct) {
        add(pair,'span','','Correct answer');
        const value=add(pair,'strong','hw-answer',q.answer);
        window.ExamLayout?.answer(value,q);
        const pattern=window.AnswerPatterns?.diagnose(q.id,raw);
        if(pattern)ctx.terms(add(parent,'p','hw-coach'),pattern.student);
      }
      ctx.terms(add(parent,'p','hw-why'),q.explanation);
      if(ctx.warmup)button(parent,'hw-example','Try a new example',()=>ctx.warmup(items.indexOf(q)));
    }
    function feedback(panel, v) {
      add(panel,'h2','hw-subheading','Feedback by question');
      const list = box(panel,'hw-feedback');
      let first = true;
      for (const [i,q] of items.entries()) {
        const raw = v.answers[q.id], correct = week.check(q.id,raw);
        const item = add(list,'details',correct?'hw-good':'hw-miss');
        const row = add(item,'summary','hw-row');
        add(row,'span','hw-num',i+1);
        add(row,'span','hw-topic',q.topic);
        add(row,'span','hw-label-score',correct?'Correct':'Incorrect');
        explanation(box(item,'hw-detail'),q,raw,correct);
        if (!correct && first) {
          item.open = true;
          first = false;
        }
      }
    }
    // Opening a saved answer must not silently start a new draft or resend a version.
    function submittedQuestion(index) {
      const q = items[index], v = latest(), raw = v.answers[q.id];
      const correct = week.check(q.id,raw);
      const {panel} = page('Week 1 · Version '+v.version);
      const header = box(panel,correct?'hw-progress hw-good':'hw-progress hw-miss');
      add(header,'strong','','Question '+(index+1)+' of '+count);
      add(header,'span','hw-label-score',correct?'Correct':'Incorrect');
      const title = add(panel,'h1','hw-heading',q.topic);
      explanation(panel,q,raw,correct);
      if (version() < limit) button(panel,'primary hw-full hw-edit','Edit this answer',() => {
        answers = copy(v.answers);
        if (saveDraft(index)) question(index,true);
      });
      button(panel,'hw-link hw-view-current','View submission',() => receipt(v));
      show(title);
    }
    function when(v) {
      return stamp(v.submitted)+' Shanghai · '+(late(Date.parse(v.submitted))?'Late':'On time');
    }
    function receipt(v, historic = false) {
      const {panel} = historic ? page('Week 1 · History',historyList,'Back to history') : page('Week 1 · Chapter 1');
      const correct = score(v);
      const title = add(panel,'h1','hw-heading',historic?'Version '+v.version:ctx.account?'Sending submission…':'Submitted on this device');
      add(panel,'p','hw-time',(historic?'':'Version '+v.version+' · ')+when(v));
      const result = box(panel,'hw-score');
      const tally = box(result,'');
      add(tally,'span','','Practice score');
      add(tally,'strong','',correct+' / '+count);
      const bar = box(result,'hw-meter');
      bar.setAttribute('aria-hidden','true');
      for (const q of items) add(bar,'span',week.check(q.id,v.answers[q.id])?'hw-hit':'');
      if (!historic) {
        if (ctx.account) {
          const note = add(panel,'p','hw-help');
          note.setAttribute('role','status');
          const retry = button(panel,'primary hw-full hw-send','Retry submission',send);
          async function send() {
            retry.hidden = true;
            title.textContent = 'Sending submission…';
            note.textContent = 'Waiting for confirmation. Keep this tab open.';
            try {
              if (ctx.account.received() < v.version) await ctx.account.flush();
              if (ctx.account.received() < v.version) throw Error();
              title.textContent = 'Submitted to your teacher';
              note.textContent = 'Version '+v.version+' received. No file to send.';
            } catch {
              title.textContent = 'Submission not confirmed';
              note.textContent = 'Saved in this tab. Check your connection before leaving.';
              retry.hidden = false;
            }
          }
          send();
        } else {
          add(panel,'p','hw-help','To hand in your work, download the record and send the file to your teacher.');
          button(panel,'primary hw-full hw-download','Download record',ctx.download);
        }
        const links = box(panel,'hw-links');
        if (ctx.account) button(links,'hw-link hw-download','Download a copy',ctx.download);
        if (version() < limit) {
          button(links,'hw-link hw-edit',work.draft?'Continue editing':'Edit submission',beginEdit);
        } else {
          add(panel,'span','hw-help','Version limit reached.');
        }
        button(links,'hw-link hw-history','View history',historyList);
        if (correct < count && typeof ctx.openMistakes === 'function') {
          button(links,'hw-link hw-mistakes','Open mistakes',ctx.openMistakes);
        }
      }
      feedback(panel,v);
      show(title);
    }
    function historyList() {
      const {panel} = page('Week 1 · Chapter 1',() => receipt(latest()),'Back to submission');
      const title = add(panel,'h1','hw-heading','Submission history');
      add(panel,'p','hw-help','Open any version to see your answers and feedback.');
      const list = box(panel,'hw-list');
      for (const v of [...work.versions].reverse()) {
        const b = button(list,'hw-row hw-version','',() => receipt(v,true));
        const text = add(b,'span','');
        add(text,'strong','','Version '+v.version+(v === latest()?' · Latest':''));
        add(text,'small','',when(v));
        add(b,'span','hw-answer',score(v)+' / '+count);
        add(b,'span','hw-change','View');
      }
      show(title);
    }

    // Never silently reuse a draft for a different student version, assignment
    // or item set. Opening a receipt is read-only, including on reload.
    const draft = work.draft;
    if (work.id !== week.id || !Array.isArray(work.versions) || work.versions.length > limit ||
        work.versions.some((v,i) => v?.version !== i+1 || !Number.isFinite(Date.parse(v.submitted)) ||
          !v.answers || complete(v.answers) !== count) ||
        (draft && (draft.base !== version() || !draft.answers))) {
      const {panel} = page('Week 1 · Chapter 1');
      const title = add(panel,'h1','hw-heading','Check your local copy');
      add(panel,'p','hw-help','This record does not match the current homework. It has been left unchanged.');
      show(title);
    } else if (draft && version() < limit) {
      answers = copy(draft.answers);
      if (target >= 0) question(target,draft.reviewing);
      else resume(draft);
    } else if (latest()) {
      if (target >= 0) submittedQuestion(target);
      else receipt(latest());
    } else {
      answers = copy({});
      question(Math.max(0,target));
    }
  }

  return Object.freeze({mount});
})();

;
'use strict';

// Original short questions for the skills in Week 1. A saved attempt refers
// to a field ID and an index, so append variants without reordering the lists.
(() => {
  const bits = (value, width) => value.toString(2).padStart(width, '0');
  const grouped = word => word.match(/..../g).join(' ');
  const invert = word => word.replace(/[01]/g, bit => bit === '1' ? '0' : '1');
  const places = value => [...bits(value, 12)].flatMap((bit, i) =>
    bit === '1' ? [2 ** (11 - i)] : []).join(' + ');

  function storage(size) {
    const answer = String(size * 1024);
    const hint = size === 1 ? 'Which power of two is just above 1000?' :
      size === 1.5 ? 'Find the bytes in one KiB and add half as many again.' :
      size < 1 ? 'Find the bytes in one KiB. ' + (size === 0.5 ? 'Halve that number.' : 'Halve it twice.') :
      'Find the bytes in one KiB. ' + (size === 2 ? 'Double that number.' : 'Double it twice.');
    const working = size === 1 ? '' : size < 1 ? ` Divide by ${1 / size} to get ${answer} bytes.` :
      size === 1.5 ? ' One and a half KiB takes 1024 + 512 = 1536 bytes.' :
      ` For ${size} KiB, multiply ${size} × 1024 = ${answer} bytes.`;
    return {
      prompt: `A file occupies ${size} KiB. How many bytes is that?`,
      answer, format: 'denary', unit: 'bytes', hint,
      explanation: 'The binary prefix Ki means 2¹⁰. One KiB holds 1024 bytes.' + working,
    };
  }

  function hexadecimal(value) {
    const byte = bits(value, 8);
    const answer = value.toString(16).toUpperCase().padStart(2, '0');
    const steps = byte.match(/..../g).map((part, index) => {
      const digit = answer[index];
      const n = parseInt(part, 2);
      return `${part} gives ${n}` + (n >= 10 ? ` (hex ${digit})` : '');
    });
    return {
      prompt: `Convert the byte ${byte} to exactly two hexadecimal digits.`,
      answer, format: 'hex', unit: '2 hex digits',
      hint: 'Split the byte in half. Each four-bit group gives one digit, with A to F for 10 to 15.',
      explanation: `${steps.join(' and ')}. Keep both digits in order to get ${answer}.`,
    };
  }

  function bcd(value) {
    const digits = [...String(value)];
    const groups = digits.map(d => bits(Number(d), 4));
    return {
      prompt: `A counter stores ${groups.join(' ')} in 8421 BCD. What denary number does it show?`,
      answer: String(value), format: 'denary', unit: 'denary',
      hint: 'Use the weights 8, 4, 2 and 1 separately for each group of four bits.',
      explanation: `Each group is one digit. Read ${digits.join(', ')} from left to right to get ${value}.`,
    };
  }

  function unsigned(value) {
    const answer = bits(value, 12);
    return {
      prompt: `Write denary ${value} in unsigned 12-bit binary. Keep the leading zeros.`,
      answer, format: 'binary', unit: '12 bits',
      hint: 'Find the largest power of two that fits, then repeat with the remainder.',
      explanation: `${value} = ${places(value)}. Set those positions to 1 and all others to 0 to get ${grouped(answer)}.`,
    };
  }

  function encode(magnitude, twos) {
    const positive = bits(magnitude, 8);
    const flipped = invert(positive);
    const answer = twos ? bits(parseInt(flipped, 2) + 1, 8) : flipped;
    return {
      prompt: `Represent denary −${magnitude} in 8-bit ${twos ? 'two’s' : 'one’s'} complement.`,
      answer, format: 'binary', unit: '8 bits',
      hint: 'Start with the positive value in eight bits. ' + (twos ? 'Flip each bit and add 1.' : 'Flip each bit and stop.'),
      explanation: `+${magnitude} is ${grouped(positive)}. Flipping all eight bits gives ${grouped(flipped)}.` +
        (twos ? ` Add 1 to get ${grouped(answer)}.` : ' That is the final one’s complement pattern.'),
    };
  }

  function decode(value) {
    const word = bits(value < 0 ? 4096 + value : value, 12);
    return {
      prompt: `A 12-bit two’s complement register contains ${grouped(word)}. What is its denary value?`,
      answer: String(value), format: 'denary', unit: 'denary',
      hint: 'Check the first bit. For a negative value, flip the bits and add 1 to find the magnitude.',
      explanation: value < 0 ?
        `The leading 1 means negative. Flip to ${grouped(invert(word))} and add 1 to get ${grouped(bits(-value, 12))}. The magnitude is ${-value}, so the value is −${-value}.` :
        `The leading 0 means the value is non-negative. Add the set positions to get ${places(value)} = ${value}.`,
    };
  }

  const items = {
    s24_13_q1_a: [2, 1, 4, 0.5, 0.25, 1.5].map(storage),
    w22_13_q9_a_i: [0x25, 0xA2, 0x0F, 0xC0, 0x7D, 0xEB].map(hexadecimal),
    w23_12_q3_b_ii: [214, 503, 702, 940, 118, 680].map(bcd),
    s25_12_q2_a: [18, 35, 69, 130, 260, 513].map(unsigned),
    s22_11_q1_b: [3, 6, 8, 12, 17, 20].map(n => encode(n, true)),
    s23_12_q4_b: [4, 9, 10, 13, 18, 24].map(n => encode(n, false)),
    s26_13_q6_c: [5, 9, 20, 26, 34, 72].map(decode),
    w25_11_q1_a_iii: [-2, -5, -7, -10, -16, -21].map(decode),
  };
  for (const list of Object.values(items)) {
    list.forEach(Object.freeze);
    Object.freeze(list);
  }
  window.GuestTransfer = Object.freeze({items: Object.freeze(items)});
})();

;
'use strict';

// A follow-up belongs to a particular homework field, even when two fields
// share a practice skill. Only the scheduler and missed variants are stored.
((root) => {
  const skills = [0, 2, 3, 1, 5, 4, 6, 6];
  const gaps = [1, 3, 7];
  const natural = n => Number.isSafeInteger(n) && n >= 0;
  const map = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const shanghaiDay = stamp => Math.floor((Date.parse(stamp) + 8 * 3600000) / 86400000);

  // The start version distinguishes two misses separated by a correction,
  // including resubmissions on the same day. A draft has no effect here.
  function sources(state) {
    const week = root.WeekOne, work = state?.homework;
    if (!week || work?.id !== week.id || !Array.isArray(work.versions) ||
        !work.versions.length || work.versions.length > 100) return [];
    const fields = week.items.map(({id}, i) => ({
      id, number:i + 1, skill:skills[i], start:0, corrected:true,
    }));
    for (const [i, v] of work.versions.entries()) {
      if (v?.version !== i + 1 || !map(v.answers) || typeof v.submitted !== 'string') return [];
      const day = shanghaiDay(v.submitted);
      if (!natural(day)) return [];
      for (const field of fields) {
        const answer = v.answers[field.id];
        if (week.validate(field.id, answer)) return [];
        const correct = week.check(field.id, answer);
        if (!correct && field.corrected) {
          field.start = v.version;
          field.day = day;
        }
        field.corrected = correct;
      }
    }
    return fields.filter(f => f.start && root.GuestTransfer?.items[f.id]?.length);
  }

  function progress(state, source, today) {
    const {id, number, skill, start, corrected} = source;
    const count = root.GuestTransfer.items[id].length;
    const prior = state.followUps?.[id];
    const active = prior?.start === start && natural(prior.day) && prior.day >= source.day &&
      natural(prior.stage) && prior.stage <= gaps.length;
    const day = active ? prior.day : source.day;
    const stage = active ? prior.stage : 0;
    const helped = active && prior.assisted === true && stage < gaps.length;
    const due = stage === gaps.length ? null : day + (helped ? 1 : gaps[stage]);
    const status = due === null ? 'kept' : due <= today ? 'due' : 'waiting';
    const valid = i => natural(i) && i < count;
    const index = valid(prior?.index) ? prior.index : 0;
    // Keep specific misses through a new cycle. Never return storage references.
    const misses = [];
    if (Array.isArray(prior?.misses)) {
      for (const m of prior.misses) {
        if (valid(m?.index) && typeof m.corrected === 'boolean' && !misses.some(p => p.index === m.index)) {
          misses.push({index:m.index, corrected:m.corrected});
        }
      }
    }
    const row = {id, number, skill, stage, due, status, index, corrected, misses};
    if (helped) row.assisted = true;
    if (active && natural(prior.independent) && prior.independent <= stage) row.independent = prior.independent;
    return {day, row};
  }

  function rows(state, today) {
    if (!natural(today)) return [];
    return sources(state).map(source => progress(state, source, today).row)
      .sort((a,b) => (a.due ?? Infinity) - (b.due ?? Infinity) ||
        Number(a.corrected) - Number(b.corrected) || a.number - b.number);
  }

  function record(state, id, index, today, correct, scheduled = false, assisted) {
    if (!map(state) || !natural(today) || !natural(index) ||
        typeof correct !== 'boolean' || typeof scheduled !== 'boolean' ||
        (assisted !== undefined && typeof assisted !== 'boolean')) return false;
    const source = sources(state).find(f => f.id === id);
    if (!source) return false;
    const count = root.GuestTransfer.items[id].length;
    if (index >= count) return false;
    const {day, row} = progress(state, source, today);
    if (today < day || (scheduled && row.status !== 'due')) return false;

    const misses = row.misses.filter(m => m.index !== index);
    if (!correct) misses.unshift({index, corrected:false});
    else if (misses.length < row.misses.length) misses.push({index, corrected:true});
    const next = {start:source.start, day, stage:row.stage, index:row.index, misses};
    if (scheduled) {
      next.day = today;
      const helped = correct && assisted === true;
      if (helped) next.assisted = true;
      next.stage = correct ? row.stage + Number(!helped) : 0;
      if (next.stage < gaps.length && !natural(today + (helped ? 1 : gaps[next.stage]))) return false;
      // Old passes still count towards the schedule. Only a recorded
      // unassisted answer is evidence of an independent check.
      if (assisted !== undefined || row.independent !== undefined) {
        next.independent = correct ? (row.independent ?? 0) + Number(assisted === false) : 0;
      }
      next.index = (index + 1) % count;
    } else {
      // An optional retry updates the exact miss only.
      if (row.assisted) next.assisted = true;
      if (row.independent !== undefined) next.independent = row.independent;
    }
    if (!map(state.followUps)) state.followUps = {};
    state.followUps[id] = next;
    return true;
  }

  root.GuestFollowUp = Object.freeze({rows, record});
})(window);

;
'use strict';

// A round can be left without a rating. The host owns the submission and
// profile, and decides whether a classroom collection service is available.
window.RoundRating = (() => {
  let serial = 0;
  const add = (host,tag,cls,text) => {
    const node = document.createElement(tag);
    node.className = cls;
    if (text != null) node.textContent = text;
    host.append(node);
    return node;
  };
  function button(host,cls,label,action) {
    const b = add(host,'button',cls,label);
    b.type = 'button';
    b.onclick = action;
    return b;
  }
  function stars(host,caption,choose,selected = 0) {
    const row = add(host,'div','rating-stars');
    row.setAttribute('role','toolbar');
    row.setAttribute('aria-label',caption);
    const buttons = [];
    function paint(level) {
      for (const b of buttons) b.classList.toggle('rating-lit',Number(b.dataset.stars) <= level);
    }
    function select(level) {
      selected = level;
      for (const b of buttons) b.setAttribute('aria-pressed',String(Number(b.dataset.stars) === level));
      paint(level);
    }
    for (let n = 1; n <= 5; n++) {
      const b = button(row,'rating-star',null,() => choose(n));
      b.dataset.stars = String(n);
      b.tabIndex = n === (selected || 1) ? 0 : -1;
      const label = n + (n === 1 ? ' star' : ' stars');
      b.setAttribute('aria-label',label);
      if (n === 5) b.title = 'Submit 5 stars without a comment';
      else if (!selected) b.setAttribute('aria-haspopup','dialog');
      const ns = 'http://www.w3.org/2000/svg';
      const icon = document.createElementNS(ns,'svg');
      const star = document.createElementNS(ns,'path');
      icon.setAttribute('viewBox','0 0 24 24');
      icon.setAttribute('aria-hidden','true');
      star.setAttribute('d','M12 2.4 15 8.7 22 9.6 16.9 14.5 18.2 21.5 12 18.1 5.8 21.5 7.1 14.5 2 9.6 9 8.7Z');
      icon.append(star);
      b.append(icon);
      buttons.push(b);
      b.onpointerenter = e => { if (e.pointerType === 'mouse') paint(n); };
      // One Tab skips all five controls. Arrow keys only preview a rating.
      b.onfocus = () => {
        for (const other of buttons) other.tabIndex = other === b ? 0 : -1;
        paint(n);
      };
      b.onblur = () => paint(selected);
      b.onkeydown = e => {
        const to = {ArrowLeft:n-2,ArrowRight:n,Home:0,End:4}[e.key];
        if (!Number.isInteger(to)) return;
        e.preventDefault();
        buttons[Math.max(0,Math.min(4,to))].focus();
      };
    }
    row.onpointerleave = () => paint(selected);
    if (selected) select(selected);
    return {buttons,select,paint};
  }

  function mount(parent,{activity,submit,cloud}) {
    const root = add(parent,'section','round-rating');
    const title = activity === 'daily' ? 'How was the Daily three?' : 'How was this practice round?';
    const destination = cloud ? 'Shared with your teacher' : 'Saved on this device only';
    const id = 'round-rating-' + (++serial);
    root.setAttribute('aria-label','Optional feedback');
    add(root,'strong','rating-question',title);
    const choices = stars(root,title,n => {
      if (busy || done) return;
      notice.replaceChildren();
      if (n === 5) save(5,'');
      else comment(n);
    });
    const note = add(root,'small','rating-destination','Optional · ' + destination);
    note.id = id;
    for (const b of choices.buttons) b.setAttribute('aria-describedby',id);
    const notice = add(root,'div','rating-notice');
    notice.setAttribute('role','status');
    let busy = false, done = false;

    async function save(n,text,popup) {
      if (busy || done || !root.isConnected) return;
      busy = true;
      const working = cloud ? 'Sending…' : 'Saving…';
      const error = cloud ? 'Could not send your rating.' : 'Could not save your rating on this device.';
      choices.paint(n);
      for (const b of choices.buttons) b.disabled = true;
      notice.textContent = working;
      if (popup) popup.pending(working);
      try {
        await submit(n,n === 5 ? '' : text.trim());
        done = true;
      } catch {
        busy = false;
        if (!root.isConnected) return;
        for (const b of choices.buttons) b.disabled = false;
        notice.replaceChildren();
        if (popup?.dialog.open) {
          popup.failed(error);
        } else {
          add(notice,'span','rating-error',error);
          const retry = button(notice,'rating-retry','Try again',() => {
            if (n === 5) save(5,'');
            else comment(n,text);
          });
          retry.focus({preventScroll:true});
        }
        return;
      }
      if (!root.isConnected) return;
      if (popup?.dialog.open) popup.dialog.close();
      root.replaceChildren(notice);
      notice.replaceChildren();
      add(notice,'div','rating-receipt',cloud ? 'Thanks! Your rating was sent to your teacher.' :
        'Thanks! Your rating was saved on this device.');
    }

    function comment(n,draft = '') {
      if (busy || done || !root.isConnected) return;
      notice.replaceChildren();
      const dialog = add(root,'dialog','rating-dialog');
      const heading = add(dialog,'h2','rating-heading',title);
      heading.id = id + '-heading';
      dialog.setAttribute('aria-labelledby',heading.id);
      const levels = stars(dialog,'Change your rating',value => {
        if (busy) return;
        n = value;
        levels.select(n);
        error.textContent = '';
        send.textContent = action;
        if (n === 5) save(n,'',popup);
      },n);
      const label = add(dialog,'label','rating-label','Comment (optional)');
      const field = add(dialog,'textarea','rating-comment');
      field.id = label.htmlFor = id + '-comment';
      field.placeholder = 'What could we improve?';
      field.autocomplete = 'off';
      field.rows = 3;
      field.maxLength = 300;
      field.value = draft;
      const counter = add(label,'span','rating-counter');
      field.oninput = () => {
        counter.textContent = field.value.length + ' / 300';
        error.textContent = '';
      };
      const hint = add(dialog,'small','rating-hint',destination + '. Please leave out names and contact details.');
      hint.id = id + '-hint';
      field.setAttribute('aria-describedby',hint.id);
      const error = add(dialog,'div','rating-error');
      error.setAttribute('role','alert');
      const actions = add(dialog,'div','rating-actions');
      const cancel = button(actions,'rating-cancel','Cancel',() => dialog.close());
      const action = cloud ? 'Send rating' : 'Save rating';
      const send = button(actions,'primary rating-submit',action,() => {
        if (n < 5 && /CS-[A-Z0-9]{8}|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\d[\s-]*){10,}/i.test(field.value)) {
          error.textContent = 'Please remove account codes and contact details.';
          field.focus();
          return;
        }
        if (n < 5 && field.value.length > field.maxLength) {
          error.textContent = 'Keep your comment to 300 characters.';
          field.focus();
          return;
        }
        save(n,field.value,popup);
      });
      const popup = {
        dialog,
        pending(message) {
          error.textContent = '';
          send.textContent = message;
          cancel.textContent = 'Close';
          for (const b of [...levels.buttons,field,send]) b.disabled = true;
        },
        failed(message) {
          error.textContent = message;
          send.textContent = 'Try again';
          cancel.textContent = 'Cancel';
          for (const b of [...levels.buttons,field,send]) b.disabled = false;
          send.focus();
        }
      };
      dialog.onclose = () => {
        dialog.remove();
        if (!busy && !done) choices.paint(0);
      };
      field.oninput();
      levels.buttons[n-1].autofocus = true;
      dialog.showModal();
    }
    return root;
  }
  return Object.freeze({mount,stars});
})();

;
'use strict';

// Choose a single memory prompt. Nothing here marks a question, rates a card
// or moves a review date. The deck view still offers all scheduled cards.
((root) => {
  // Practice skill -> concept cards, most direct first. Exercise numbers
  // and card IDs refer to different things. No card covers bit packing or
  // percentage saved closely enough to claim a link to these mistakes.
  const concepts = [
    [0], [1], [2], [3],              // storage, binary, hex, BCD
    [10], [10,12], [11], [13],       // signs and arithmetic
    [20], [20], [22], [],            // character codes
    [30], [33], [31], [31,30],       // images
    [42,40], [41], [43], [41],       // audio
    [51,52], [51], [50], [],         // compression
  ];
  for(const [card,id] of root.GuestNetworks?.links||[])(concepts[id]??=[]).push(card);

  const inTrack = (state,i) => root.GuestNetworks?.inChapter?.(state,i) ?? i < 6;

  // The same prompt can be rated from Today, Saved or Mistakes while a
  // scheduled round is paused. Retain the answered prefix for the summary.
  function resume(state, today, topics, ready) {
    const round = state.sessions?.cardReview;
    if (!round || round.day !== today || round.cards !== true) return null;
    const {ids,pos,results} = round;
    if (!Array.isArray(ids) || !Number.isInteger(pos) || pos < 0 || pos >= ids.length ||
        !Array.isArray(results) || results.length !== pos || !results.every(r => typeof r === 'boolean') ||
        new Set(ids).size !== ids.length || !ids.every(id => {
          if (!Number.isInteger(id) || id < 0) return false;
          const i = Math.floor(id / 10);
          return inTrack(state,i) && topics[i]?.cards?.[id % 10];
        })) return null;
    // An explicitly requested second pass on Again cards is allowed today,
    // even though those cards have already been scheduled for tomorrow.
    const pending = ids.slice(pos).filter(id => round.title === 'Review' ?
      state.cards?.[id] === false : ready.includes(id));
    if (!pending.length) return null;
    if (pos + pending.length === ids.length) return round;
    return {...round, ids:ids.slice(0,pos).concat(pending), results:results.slice()};
  }

  function application(state, topics) {
    const round = state.sessions?.apply;
    if (!round || round.cards || round.pos !== 0 || !Array.isArray(round.ids) || round.ids.length !== 1 ||
        !Array.isArray(round.results) || round.results.length > 1 ||
        !round.results.every(r => typeof r === 'boolean')) return null;
    const id = round.ids[0];
    if (!Number.isInteger(id) || id < 0) return null;
    const i = Math.floor(id / 4);
    const items = topics[i]?.skills?.[id % 4]?.items;
    if (!inTrack(state,i) || !items?.length) return null;
    // A completed response can resume its feedback only on the same prompt.
    if (round.results.length || round.item !== undefined) {
      if (!Number.isInteger(round.item) || !items[round.item]) return null;
    }
    return round;
  }

  function pick(state, today, topics, pendingIds) {
    const homework = root.GuestFollowUp.rows(state, today);
    const planned = state.sessions?.daily;
    const pending = pendingIds ?? (planned?.day === today && Array.isArray(planned.ids)
      ? planned.ids.slice(planned.results?.length || 0, 3) : []);
    const avoid = new Set();
    for (const id of pending) {
      const skill = Number.isInteger(id) ? id : homework.find(row => row.id === id)?.skill;
      for (const card of concepts[skill] || []) avoid.add(card);
      if (skill === 6) avoid.add(10); // decoding a negative value can use negation
    }

    // A draft supplies no evidence. Wait until at least the next Shanghai
    // day after submission. A practice miss can also inform the card after
    // the student has answered that question today.
    const links = new Map();
    function link(row, skill, reason) {
      if (row.stage !== 0 || row.due < today - 6) return;
      for (const id of concepts[skill] || []) {
        if (!links.has(id)) links.set(id, reason);
      }
    }
    // A failed Daily three transfer has already moved its next due date to
    // tomorrow. It is still eligible once the scheduled attempt is recorded.
    const log = state.logs?.[today] ?? (planned?.day === today ? planned.history : null);
    for (const row of homework) {
      const missed = row.due === today + 1 && Array.isArray(log) && log.slice(0,3).some(r =>
        r?.id === row.id && r.scheduled === true && r.correct === false);
      if (missed || (row.due <= today && (!row.corrected || row.misses.some(m => !m.corrected)))) {
        link(row, row.skill, 'From homework');
      }
    }
    const practice = root.GuestRecall.queue(state, today);
    for (const row of practice) {
      if (row.due <= today + 1) link(row, row.id, 'From a missed question');
    }

    const entries = new Map(root.GuestCards.queue(state, today).map(r => [r.id, r]));
    const ids = topics.flatMap((topic, i) => inTrack(state,i) ?
      topic.cards.map((_, j) => 10 * i + j) : []);
    const seen = id => typeof state.cards?.[id] === 'boolean';
    const calendar = root.GuestCards.calendar(state, today);
    const history = Object.keys(calendar).map(Number).filter(day => day < today)
      .sort((a,b) => b-a).map(day => calendar[day]).filter(id=>inTrack(state,Math.floor(id/10)));
    const available = ids.filter(id => id !== calendar[today] &&
      (!entries.has(id) || entries.get(id).day < today));
    const safe = available.filter(id => !avoid.has(id));
    const pool = safe.length ? safe : available;
    const ready = pool.filter(id => !entries.has(id) || entries.get(id).status === 'due');
    const due = ready.filter(id => entries.has(id) || state.cards?.[id] === false)
      .sort((a, b) => (entries.get(a)?.due ?? 0) - (entries.get(b)?.due ?? 0));
    const fresh = ready.filter(id => !seen(id));
    const linked = [...links.keys()];

    // Reserve space for new material after two repeat picks, including a
    // card rated Again on consecutive visits. Use study days, not weekdays.
    const repeated = history.length >= 2 && (history[0] === history[1] ||
      (history.includes(history[0], 1) && history.includes(history[1], 2)));
    if (!fresh.length || !repeated) {
      // A stubborn Again should not indefinitely crowd out older reviews.
      // After a week overdue they share the same oldest-first priority.
      const urgent = due.find(id => !state.cards[id] || entries.get(id).due <= today - 7);
      if (urgent !== undefined) {
        return {id:urgent, reason:state.cards[urgent] ? 'Due for review' : 'Marked Again'};
      }
      const match = linked.find(id => ready.includes(id));
      if (match !== undefined) return {id:match, reason:links.get(match)};
      if (due.length) return {id:due[0], reason:'Due for review'};
    }
    if (fresh.length) {
      const match = linked.find(id => fresh.includes(id));
      if (match !== undefined) return {id:match, reason:links.get(match)};
      // Move to a different topic before introducing another card from
      // the same deck. Keep the original teaching order inside each deck.
      const firstVisits = [...new Set(history.reverse())];
      const previous = Math.floor((firstVisits.at(-1) ?? -1) / 10);
      if (state.chapter === 3 && topics.length === 24 && firstVisits.length) {
        // Introduce a programming concept between Paper 3 topics. Only
        // change new-card order after all review and transfer priorities.
        const order = [15,21,16,17,22,18,19,23,20];
        const start = order.indexOf(previous) + 1;
        for (let i=0; i<order.length; i++) {
          const topic = order[(start+i)%order.length];
          const id = fresh.find(n=>Math.floor(n/10)===topic);
          if (id !== undefined) return {id, reason:'New card'};
        }
      }
      return {id:fresh.find(id => Math.floor(id / 10) > previous) ?? fresh[0], reason:'New card'};
    }
    // A fully rated bank may be between due dates. Pick the nearest review
    // without treating this early recall as a successful scheduled review.
    const id = pool.slice().sort((a, b) => (entries.get(a)?.due ?? 0) - (entries.get(b)?.due ?? 0))[0];
    return {id:id ?? ids[0], reason:'Recall practice'};
  }

  root.GoalCard = Object.freeze({pick,resume,application,cardsFor:id=>[...(concepts[id]||[])]});
})(window);

;
'use strict';

window.GoalWeek = (() => {
  // Day numbers already follow the Shanghai calendar. Use UTC only to
  // format the corresponding date, even when the device is elsewhere.
  const weekday = new Intl.DateTimeFormat('en-GB',{weekday:'short',timeZone:'UTC'});
  const dateLabel = new Intl.DateTimeFormat('en-GB',{
    weekday:'long',day:'numeric',month:'long',timeZone:'UTC'
  });

  function streak(today,days,cardDays) {
    const active = new Set([...days,...cardDays]);
    // Yesterday's run stays alive until today's opportunity has passed.
    const end = active.has(today) ? today : today-1;
    let length = 0;
    while (active.has(end-length)) length++;
    return length;
  }

  function add(parent,tag,cls,label) {
    const node = document.createElement(tag);
    node.className = cls;
    if (label !== undefined) node.textContent = label;
    parent.append(node);
    return node;
  }

  function icon(parent,kind) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const path = (d,fill) => {
      const p = document.createElementNS(ns,'path');
      p.setAttribute('d',d);
      p.setAttribute('fill',fill);
      svg.append(p);
    };
    if (kind === 'flame') {
      path('M12 23a9 9 0 0 1-9-9c0-3 1.6-5.6 3.5-7.4 0 2 .7 3.2 1.6 3.9C9 7 12 6 11 1c4 1.5 6 5.5 5.7 9.6 1-.6 1.8-1.7 2.1-3C20.5 10 21 12 21 14a9 9 0 0 1-9 9Z','#ed6c28');
      path('M12 22a4.5 4.5 0 0 1-4.5-4.5c0-2.8 3.3-4.6 4.6-7.4.2 3.2 4.4 4.6 4.4 7.4A4.5 4.5 0 0 1 12 22Z','#ffd063');
    } else {
      path('M4 12L9.4 17.5 20 6.5','none');
    }
    parent.append(svg);
  }

  function render(host,{today,days,cardDays,openDay,scenes,openWeek}) {
    const daily = new Set(days),cards = new Set(cardDays);
    const length = streak(today,days,cardDays);
    const week = add(host,'section','goal-week');
    week.setAttribute('aria-label','Last 7 days of daily goals');
    const summary = add(week,'div','goal-week-summary');
    const heading = add(summary,openWeek?'button':'strong',openWeek?'goal-run open-week':'goal-run');
    if (length) icon(heading,'flame');
    add(heading,'span','',length>=90 ? '90+ day streak' : length ? length+'-day streak' : 'Last 7 days');
    if (openWeek) {
      heading.type = 'button';
      heading.title = 'View your week';
      heading.setAttribute('aria-label',heading.textContent+' · View your week');
      heading.setAttribute('aria-haspopup','dialog');
      heading.onclick = openWeek;
    }
    if(scenes) scenes(summary);
    else add(summary,'span','goal-rule',length ? 'Either goal counts' : 'Either goal starts a streak');
    const strip = add(week,'div','goal-dates');
    for (let d=today-6; d<=today; d++) {
      const count = Number(daily.has(d))+Number(cards.has(d));
      const stamp = new Date(d*86400000);
      const day = add(strip,count ? 'button' : 'div','goal-day');
      const when = (d===today ? 'Today, ' : '')+dateLabel.format(stamp);
      if (count) {
        const progress = count===2 ? 'Both goals complete' :
          (daily.has(d) ? 'Daily three' : 'One flashcard')+' complete, 1 of 2 goals';
        day.type = 'button';
        day.title = when+' · '+progress;
        day.setAttribute('aria-label',day.title+'. View details');
        day.setAttribute('aria-haspopup','dialog');
        day.onclick = () => openDay(d);
      } else {
        day.setAttribute('role','img');
        day.setAttribute('aria-label',when+', no goals recorded');
      }
      if (d===today) day.setAttribute('aria-current','date');
      add(day,'span','goal-weekday',d===today ? 'Today' : weekday.format(stamp));
      const mark = add(day,'span','goal-stamp '+['empty','partial','full'][count]);
      if (count===2) icon(mark,'check');
      else mark.textContent = stamp.getUTCDate();
    }
  }
  return Object.freeze({render,streak});
})();

;
'use strict';

window.GoalRecap = (() => {
  function add(parent,tag,cls='',text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text!==undefined) node.textContent = text;
    parent.append(node);
    return node;
  }

  // Only the outcome and an optional closed hint code leave this form.
  // Keep the first attempt and the review calendar unchanged.
  function retry(detail,row,status,{check,record,offer},onFixed) {
    const form = add(detail,'form','recap-retry');
    form.autocomplete = 'off';
    const choice=row.item.format==='choice';
    let input;
    if(choice){
      input=window.GuestNetworks.choices(form,row.item,add).querySelector('input');
    }else{
      window.ExamLayout?.working(form,row.item);
      const field = add(form,'label','field');
      input = add(field,'input');
      input.placeholder = 'Try again';
      input.setAttribute('aria-label','Retry '+row.skill.name);
      input.maxLength = 32;
      input.spellcheck = false;
      input.autocapitalize = 'off';
      input.setAttribute('autocorrect','off');
      if (row.item.format==='binary') window.ExamLayout?.input(input,row.item.answer.length);
      if (row.item.unit) add(field,'span','',row.item.unit);
    }
    const submit=add(form,'button','primary','Check');
    submit.type='submit';
    if(choice){
      submit.disabled=true;
      form.onchange=()=>{submit.disabled=!form.querySelector('input:checked');note.textContent='';};
    }
    const note = add(detail,'p','recap-result');
    note.setAttribute('role','status');
    form.onsubmit = e => {
      e.preventDefault();
      if (!form.isConnected) return;
      let answer,right;
      try {
        answer=choice?window.GuestNetworks.read(form,row.item):input.value;
        right=check(row.item,answer);
      }
      catch (error) { note.textContent = error.message; input.focus(); return; }
      const coach = window.RepairCoach;
      const code = !choice && !right && coach && Number.isInteger(row.id)
        ? coach.match(row.id,row.index,coach.normalise(row.item,input.value)) : undefined;
      const saved = record(row,right,code);
      if (right && saved===true) {
        status.className = 'was-fixed';
        status.textContent = 'Corrected';
        form.remove();
        note.textContent = 'Correct. Your score and review dates stay the same.';
        note.classList.add('is-fixed');
        offer?.(detail,row.id,row.index);
        if (onFixed) {
          onFixed(note);
          return;
        }
        note.tabIndex = -1;
        note.focus({preventScroll:true});
        return;
      }
      const reason=choice&&!right ? row.item.tips?.[row.item.options.indexOf(answer)] : undefined;
      if (saved) {
        status.className = 'was-missed';
        status.textContent = 'Missed';
        const tip = reason || (code && coach.exercise(row.id,row.index,code)?.tip);
        note.textContent = 'Not quite. '+(tip || row.item.hint || 'Try again or check the solution.');
      } else {
        note.textContent = (right ? 'Correct.' : 'Not quite.')+(reason?' '+reason:'')+' Could not save this retry.';
      }
      if(choice){
        note.tabIndex=-1;
        note.focus({preventScroll:true});
        note.scrollIntoView({block:'nearest'});
      }else{
        input.focus();
        input.select();
      }
    };
  }

  function question(body,row,options,{fixed=false,expanded,onFixed}) {
    const {item,skill,correct} = row;
    const {terms} = options;
    const detail = add(body,onFixed?'article':'details','recap-row');
    if (!onFixed) detail.open = expanded;
    const summary = add(detail,onFixed?'div':'summary',onFixed?'recap-fix-skill':'');
    add(summary,'span','',skill.name);
    const status = add(summary,'small',correct?'was-right':fixed?'was-fixed':'was-missed',
      correct?(row.hintUsed?'With hint':'Correct'):fixed?'Corrected':'Missed');
    if (skill.number) add(detail,'small','recap-note','Practice only · Homework unchanged');
    else if (row.scheduled) add(detail,'small','recap-note','Scheduled review');
    const prompt=add(detail,'div','recap-question');
    terms(add(prompt,'p','recap-prompt'),item.prompt);
    options.marks?.mount(prompt,{kind:skill.number?'follow':'practice',id:row.id,index:row.index},{compact:true,label:skill.name});
    if (!correct && !fixed) retry(detail,row,status,options,onFixed);
    const solution = add(detail,'details','recap-solution');
    add(solution,'summary','','Solution');
    const box = add(solution,'div','worked');
    const unit = item.format==='denary' && item.unit && item.unit!=='denary' ? ' '+item.unit : '';
    const value=add(box,'strong','',item.answer+unit);
    window.ExamLayout?.answer(value,item);
    terms(add(box,'p'),item.explanation);
    if(!correct)options.quickCheck?.(box,row);
    solution.open = correct || fixed;
    if(correct||fixed)options.offer?.(detail,row.id,row.index);
    return prompt.querySelector('.recap-prompt');
  }

  // Keep the original score immutable. Only successful, saved retries move
  // the counter, and only the learner's button changes the visible question.
  function corrections(body,options,missed,fixed,close) {
    const progress=add(body,'div','recap-fix-progress');
    const count=add(progress,'span');
    count.setAttribute('role','status');
    const meter=add(progress,'progress');
    meter.setAttribute('aria-hidden','true');
    meter.max=missed.length||1;
    meter.hidden=!missed.length;
    function update(){
      count.textContent=missed.length?fixed.size+' of '+missed.length+' corrected':'No questions to correct.';
      meter.value=fixed.size;
    }
    update();
    const panel=add(body,'div');
    const first=()=>missed.find(row=>!fixed.has(row));
    function action(next){
      const button=add(panel,'button','primary recap-next-fix',next?'Next missed question':options.backLabel||'Back to Today');
      button.type='button';
      button.onclick=()=>{
        if (!button.isConnected) return;
        if (next) show(next).focus({preventScroll:true});
        else close();
      };
      return button;
    }
    function show(row){
      panel.replaceChildren();
      if (!row) return action();
      const prompt=question(panel,row,options,{onFixed(note){
        fixed.add(row);
        update();
        const button=action(first());
        note.after(button);
        button.focus({preventScroll:true});
        button.scrollIntoView({block:'nearest'});
      }});
      prompt.tabIndex=-1;
      body.scrollTop=0;
      return prompt;
    }
    return show(first());
  }

  function questions(body,options,close) {
    const {rows,corrected,focus} = options;
    const caption = add(body,'div','recap-caption');
    add(caption,'strong','',rows?.length<3?'Daily practice':'Daily three');
    if (!rows?.length) {
      add(caption,'span','','Completed');
      add(body,'p','recap-note','Questions were not saved for this check-in.');
      return;
    }
    const score = rows.filter(row=>row.correct).length;
    add(caption,'span','','Original score · '+score+' / '+rows.length);
    const missed=rows.filter(row=>!row.correct);
    const fixed=new Set(missed.filter(row=>corrected(row)));
    if(focus==='fix')return corrections(body,options,missed,fixed,close);
    const first=missed.find(row=>!fixed.has(row))??missed[0]??rows[0];
    for(const row of rows)question(body,row,options,{fixed:fixed.has(row),expanded:focus!=='card'&&row===first});
  }

  function flashcard(body,{card,terms,focus,daily,marks}) {
    const detail = add(body,'details','recap-row recap-card');
    detail.open = focus==='card' || !daily;
    add(detail,'summary','','Flashcard · '+card.topic);
    const prompt=add(detail,'div','recap-question');
    terms(add(prompt,'p','recap-prompt'),card.front);
    marks?.mount(prompt,{kind:'card',id:card.id},{compact:true,label:card.topic});
    const answer = add(detail,'details','recap-solution');
    add(answer,'summary','','Answer');
    terms(add(answer,'p','worked'),card.back);
  }

  function open(options) {
    const {date,card,daily,focus} = options;
    const from = document.activeElement;
    const fixing=focus==='fix'&&daily;
    const dlg = add(document.body,'dialog',fixing?'recap recap-fix':'recap');
    const header = add(dlg,'div','recap-header');
    add(header,'h2','',date).id = 'recap-title';
    dlg.setAttribute('aria-labelledby','recap-title');
    const done = add(header,'button','small-btn',fixing?'Close':'Done');
    done.type = 'button';
    done.autofocus = true;
    done.onclick = () => dlg.close();
    const body = add(dlg,'div','recap-body');
    if (card && focus==='card') flashcard(body,options);
    const initial=daily?questions(body,options,done.onclick):null;
    if (card && focus!=='card' && !fixing) flashcard(body,options);
    if (!daily && !card) add(body,'p','recap-note','No details were saved for this day.');
    dlg.onclose = () => {
      dlg.remove();
      options.closed?.();
      if (from?.isConnected) from.focus({preventScroll:true});
    };
    dlg.showModal();
    initial?.focus({preventScroll:true});
  }
  return Object.freeze({open});
})();

;
'use strict';

// Start with a real Chapter 1 card. A reveal alone is never a learning event.
// Existing study records and links directly into the library always take priority.
window.FirstSteps = (() => {
  const cardId = 2;
  function phase(state, hash) {
    if (state.chapter===2 || state.chapter===3 || !['','#today'].includes(hash) ||
        state.guide === 'skip' || state.days.length) return null;
    if (state.homework?.draft || state.homework?.versions?.length) return null;
    if (state.reasoning||state.reasoningPending||state.labs||state.studio||state.g12Recall||state.networkChecks) return null;
    if (state.guide === 'daily' && typeof state.cards[cardId] === 'boolean') {
      if (Object.keys(state.cards).length > 1 || Object.keys(state.sessions||{}).some(k=>k!=='daily')) return null;
      if (Object.keys(state.tries||{}).some(k=>!state.sessions?.daily?.ids?.includes(Number(k)))) return null;
      return 'daily';
    }
    if (['cards','tries','sessions','reviews','passed','skillMisses','marks','warmupMisses'].some(k => Object.keys(state[k] || {}).length)) return null;
    return 'card';
  }

  function render(host, {step, card, paused, known, add, button, art, terms, rate, start, skip}) {
    const daily = step === 'daily';
    const panel = add(host,'section','first-steps banner');
    panel.setAttribute('aria-label','Quick start');
    art(panel,'meadow');
    const content = add(panel,'div','first-copy');
    const bar = add(content,'div','first-bar');
    const label = add(bar,'strong','',daily ? 'Step 2 · Daily three' : 'Step 1 · Flashcard');
    label.setAttribute('aria-label',daily ? 'Step 2 of 2, Daily three' : 'Step 1 of 2, One flashcard');
    const track = add(bar,'span','first-track');
    track.setAttribute('aria-hidden','true');
    add(track,'i',daily ? 'complete' : 'current');
    add(track,'i',daily ? 'current' : '');
    const title = add(content,'h2');
    if (daily) {
      title.textContent = paused ? 'Pick up where you left off' : 'Daily three unlocked!';
      const message = paused ? paused.results.length+' of 3 answered. Your place is saved.' :
        (known ? 'Card recalled. ' : 'We’ll bring that card back. ')+'Try three short questions. Use a hint if you need one.';
      add(content,'p','first-guide',message);
      button(content,'primary',paused ? 'Continue daily three' : 'Start daily three',start);
      add(content,'span','first-next','Finish to unlock your weekly review.');
    } else {
      terms(title,card.front);
      const turn = add(content,'div','first-turn');
      add(turn,'p','first-guide','Think of your answer, then flip the card.');
      button(turn,'primary','Show answer',() => {
        turn.replaceChildren();
        const answer = add(turn,'p','first-answer');
        terms(answer,card.back);
        answer.tabIndex = -1;
        const line = add(turn,'p','first-guide','Did you remember it?');
        const choices = add(turn,'div','pair');
        choices.setAttribute('role','group');
        choices.setAttribute('aria-label',line.textContent);
        for (const [rating,caption] of [[false,'Again'],[true,'Got it']]) {
          button(choices,rating?'primary':'secondary',caption,() => {
            if (turn.isConnected) rate(cardId,rating);
          });
        }
        add(turn,'span','first-next','Either choice unlocks Daily three.');
        answer.focus({preventScroll:true});
      });
      add(turn,'span','first-next','Next up · Daily three');
    }
    button(content,'first-skip','Skip guide',skip);
    return title;
  }
  return Object.freeze({phase,render});
})();

;
'use strict';

// Practice reserves four consecutive skill IDs per topic. Card IDs overlap those
// numbers and homework follow-ups have their own marks and review schedules.
window.TopicPlan = (() => {
  const natural = n => Number.isSafeInteger(n) && n >= 0;

  function plan(state, topics, topic) {
    const unit = topics?.[topic];
    if (!natural(topic) || topic >= topics?.length || !Array.isArray(unit?.skills) || unit.skills.length !== (topic<6?4:3)) return null;
    const ids = Array.from({length:unit.skills.length},(_,i) => 4*topic+i);
    const passed = state?.passed;
    const remaining = ids.filter(id => (!passed || !Object.hasOwn(passed,id) || passed[id] !== true) &&
      !window.GuestRecall?.mastered?.(state,id));
    return {topic,name:unit.name,passed:ids.length-remaining.length,total:ids.length,remaining,resume:false,key:'focus'};
  }

  function resumable(session, topics, topic, today, focus, state) {
    if (!session || session.cards || session.optional || session.title === 'Review' ||
        !natural(session.day) || session.day > today) return false;
    if (focus && session.scheduled?.length) return false;
    const {ids,results,pos,item} = session;
    if (!Array.isArray(ids) || !ids.length || ids.length > 4 || new Set(ids).size !== ids.length ||
        !ids.every(id => natural(id) && Math.floor(id/4) === topic && id%4<topics[topic].skills.length) ||
        !Array.isArray(results) || !results.every(value => typeof value === 'boolean') ||
        !natural(pos) || results.length > ids.length || ![pos,pos+1].includes(results.length)) return false;
    // A unit can now omit skills that were already mastered at launch.
    // Optional retries are rejected above.
    if (!focus && ids.some((id,i) => i>0 && id<=ids[i-1])) return false;
    if (!focus && topics[topic].skills.some((_,i)=>{
      const id=topic*4+i;
      return !ids.includes(id)&&!window.GuestRecall.mastered?.(state,id);
    })) return false;
    // A feedback screen must retain the exact prompt it was marked against.
    if (results.length > pos) {
      const items = topics[topic].skills[ids[pos]%4]?.items;
      if (!natural(item) || (items && !items[item])) return false;
    }
    return true;
  }

  // A last answer can earn the reward before the learner dismisses its
  // feedback. Keep that screen accessible even when no new practice is due.
  function pending(state, topics, today) {
    const session = state?.sessions?.focus;
    const first = session?.ids?.[0];
    if (!natural(first)) return null;
    const topic = Math.floor(first/4);
    const entry = plan(state,topics,topic);
    if (!entry || !resumable(session,topics,topic,today,true)) return null;
    return {...entry,resume:true};
  }

  function unanswered(session, remaining) {
    return session.ids.slice(session.results.length).some(id => remaining.includes(id));
  }

  function closest(state, topics, today) {
    const inTrack = i => window.GuestNetworks?.inChapter?.(state,i) ?? i < 6;
    const focus = pending(state,topics,today);
    if (focus && inTrack(focus.topic) && unanswered(state.sessions.focus,focus.remaining)) return focus;
    const due = new Set(window.GuestRecall.queue(state,today).filter(r => r.status === 'due').map(r => r.id));
    const candidates = [];
    for (let topic=0; topic<topics.length; topic++) {
      if (!inTrack(topic)) continue;
      const entry = plan(state,topics,topic);
      if (!entry?.remaining.length) continue;
      const key = 'skills-'+topic;
      const session = state?.sessions?.[key];
      if (resumable(session,topics,topic,today,false,state) && unanswered(session,entry.remaining)) {
        entry.key = key;
        entry.resume = true;
      }
      candidates.push(entry);
    }
    const hasDue = entry => entry.remaining.some(id => due.has(id));
    candidates.sort((a,b) => b.resume-a.resume || b.passed-a.passed || hasDue(b)-hasDue(a) || a.topic-b.topic);
    return candidates[0] || null;
  }

  return Object.freeze({closest,pending});
})();

;
'use strict';

// Cosmetic, private milestones. They never affect marks, assignment access,
// or review intervals. No page visit or card flip earns a day on its own.
window.StudyScenes = (() => {
  const titles = {meadow:'Meadow',coast:'Paper boat',grove:'Autumn grove',starlight:'Starlight'};
  const steps = {grove:3,starlight:7};
  const ids = Object.keys(titles);

  function progress(state,today) {
    const days = [...new Set([...(state.days || []), ...Object.keys(window.GuestCards.calendar(state,today)).map(Number)])]
      .filter(d=>Number.isSafeInteger(d) && d>=0 && d<=today).sort((a,b)=>a-b);
    let best = 0, count = 0;
    for (const [i,day] of days.entries()) {
      count = day===days[i-1]+1 ? count+1 : 1;
      best = Math.max(best,count);
    }
    const previous = state.scenes;
    if ([3,7].includes(previous?.run)) best = Math.max(best,previous.run);
    const run = best>=7 ? 7 : best>=3 ? 3 : 0;
    const complete = Array.from({length:6},(_,i)=>i).some(i=>
      [0,1,2,3].every(j=>state.passed?.[4*i+j]===true)) ||
      window.GuestRecall?.networks?.complete(state.passed);
    const earned = ids.filter(id=>id==='meadow'||(id==='coast' ? complete : run>=steps[id]));
    const choice = earned.includes(previous?.choice) ? previous.choice : 'meadow';
    const seen = earned.filter(id=>id!=='meadow' &&
      (id===choice || (Array.isArray(previous?.seen) && previous.seen.includes(id))));
    const fresh = earned.filter(id=>id!=='meadow'&&!seen.includes(id));
    const current = window.GoalWeek.streak(today,days,[]);
    return {choice,current,earned,fresh,record:earned.length>1 ? {choice,run,seen} : null};
  }

  function icon(host,kind) {
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('viewBox','0 0 24 24');
    const shapes={
      lock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM8 10V7a4 4 0 0 1 8 0v3M12 15v2',
      tick:'M4 12 9 17 20 6',
      picture:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Zm-2 12 6-6 6 6 3-3 3 3M15 8h.3'
    };
    p.setAttribute('d',shapes[kind]);
    svg.append(p);host.append(svg);
  }

  function label(button,view) {
    button.replaceChildren();
    icon(button,'picture');
    const total = view.earned.length+' of '+ids.length+' unlocked';
    button.append(view.fresh.length ? 'New scene' : 'My scenes');
    button.classList.toggle('has-new',!!view.fresh.length);
    button.setAttribute('aria-label','My scenes · '+total+(view.fresh.length?' · New scene':''));
    button.setAttribute('aria-haspopup','dialog');
  }

  function open({view,plan,add,button,art,save,start}) {
    const dlg=add(document.body,'dialog','scene-dialog');
    const heading=add(dlg,'div','scene-heading');
    add(heading,'h2','','My scenes').id='scene-title';
    dlg.setAttribute('aria-labelledby','scene-title');
    const done=button(heading,'small-btn','Done',()=>dlg.close());
    done.autofocus=true;
    const copy=add(dlg,'p','scene-instruction','Choose a background for Today.');
    copy.setAttribute('role','status');
    const grid=add(dlg,'div','scene-grid');
    let selected=view.choice;
    function select(id) {
      if (!view.earned.includes(id)) return;
      if (!save(id)) {
        copy.textContent='Could not save. Check your connection or browser storage.';
        return;
      }
      selected=id;
      for (const tile of grid.children) {
        const active=tile.dataset.scene===selected;
        tile.setAttribute('aria-pressed',String(active));
        if (!tile.disabled) tile.querySelector('small').textContent=active?'In use':'Available';
      }
      copy.textContent='Selected · '+titles[id];
    }
    for (const id of ids) {
      const locked=!view.earned.includes(id),active=id===selected;
      const tile=button(grid,'scene-tile','',()=>select(id));
      tile.type='button';
      tile.dataset.scene=id;
      tile.disabled=locked;
      tile.setAttribute('aria-pressed',String(active));
      const picture=add(tile,'span','scene-picture');
      art(picture,id);
      const mark=add(picture,'span','scene-mark');
      icon(mark,locked?'lock':'tick');
      add(tile,'strong','',titles[id]);
      const status=locked?(id==='coast'?'Finish one topic':steps[id]+'-day streak'):active?'In use':'Available';
      add(tile,'small','',status);
      if (locked)tile.setAttribute('aria-label',titles[id]+' locked · '+status);
    }
    if (plan) {
      const area=add(dlg,'div','scene-topic');
      const detail=add(area,'div');
      add(detail,'strong','',plan.name);
      add(detail,'span','',plan.passed+' / '+plan.total+' skills passed');
      const n=plan.remaining.length;
      const action=plan.resume?'Continue':n===1?'Try 1 question':'Try '+n+' questions';
      button(area,'small-btn',action,()=>{dlg.close();start();});
      if (!view.earned.includes('coast')) {
        const hint=plan.targets?.length?'Pass '+plan.targets.join(' and ')+' to unlock Paper boat.':
          'Pass every skill in one topic to unlock Paper boat. You can do this over several days.';
        add(dlg,'p','scene-note',hint);
      }
    }
    const next=view.earned.includes('starlight')?null:view.earned.includes('grove')?'starlight':'grove';
    if (next) {
      const run=add(dlg,'div','scene-streak');
      add(run,'strong','',view.current+' / '+steps[next]+' days');
      add(run,'span','','Finish either daily goal each day for '+titles[next]+'.');
    }
    dlg.onclose=()=>dlg.remove();
    dlg.showModal();
  }

  return Object.freeze({progress,label,open,titles:Object.freeze(titles)});
})();

;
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
  // All choice banks share the same link format and reserve a fourth ID.
  const choiceHints = [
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

  // G12 skills mix notation, code, calculations and short case studies.
  // Keep an alternative hint for each item in the published variant order.
  const paperHints = {
    60: [
      'Try assigning a fourth state. Which type could reject it solely because it is missing from the list?',
      'Look at the finishing time and the name. Can one structure give both parts names and their own types?',
      'Imagine checking whether the pass opens a particular room. Should it matter how often the room was added?',
      'If the next task changes, the list should still refer to that same task without copying its data.',
    ],
    61: [
      'Would a scan with a low ticket number have to be inserted before earlier scans?',
      'An index can change the way you find a record without moving that record on disk.',
      'Group each key into whole tens. Which one has the same amount left over as the stored key?',
      'Draw the slots in a circle and cross out the occupied ones. Follow the rule for passing the last slot.',
    ],
    62: [
      'The first two fractional positions have weights of one half and one quarter. Apply the power of two afterwards.',
      'Try doubling the mantissa. What must happen to the power of two to keep the product unchanged?',
      'Consider two nearby readings and then two readings far apart. Which field helps with each comparison?',
      'Is the result too close to zero to represent, or too large in magnitude?',
    ],
    64: [
      'If the phone is switched off, the laptop should still be able to retrieve the read status from the server.',
      'Sketch the journey from sender to inbox. This step happens before the recipient opens a mail app.',
      'The client can issue a directory command while using another connection for the contents of a file.',
      'Imagine a player who has received just one piece. Can that player already help someone else download it?',
    ],
    65: [
      'The machine already has the data. Which level knows which local process should receive it?',
      'Consider what the router needs to read to decide where a packet goes beyond its current network.',
      'Which level works directly with the local hardware and its frame format?',
      'Picture a web request inside a TCP segment, inside an IP packet, inside a frame. Start at the centre.',
    ],
    66: [
      'The callers stay connected while neither speaks. Does silence end the call?',
      'Imagine only one meter is active. How much of the shared route could it use?',
      'The packets share a destination. What tells the receiver which part of the message belongs first?',
      'Should later packets depend on the old route if the router can now reach the destination another way?',
    ],
    68: [
      'Identify where the counter must be when the processor adds one, then where it must be after the update.',
      'Count how often the loop would need to fetch the counter if it lived only in main memory.',
      'Draw three instruction timelines. Look for overlap rather than a change in the length of each stage.',
      'After the interrupt, what values must be in the registers for the next instruction to work correctly?',
    ],
    69: [
      'Are the processing units choosing their own operations or all responding to the same command?',
      'Write one line for each processor. See whether both its instructions and its data can vary independently.',
      'Which parts of a computer can be presented separately to each guest while sharing the same machine?',
      'Adding limits together is useful only if the host can supply that much memory at once.',
    ],
    70: [
      'The low bit gives the sum. The next bit gives the carry to the next column.',
      'Use the row for two high inputs in the JK table, then apply it once to the initial stored value.',
      'Move the negation inside the brackets. What must happen to the operation joining the two terms?',
      'If B switches from zero to one, does the output differ between the two cells?',
    ],
    72: [
      'The disk has done its job. Is the CPU available to this process yet?',
      'Write B then C in a line. Where does a job go once its current turn ends?',
      'If the new job ran now, would it finish sooner than the job already using the CPU?',
      'List the waiting jobs by length. Which one can be done soonest?',
    ],
    73: [
      'Imagine the stack growing while the code stays the same size. Which method can give each its own region?',
      'The next attempt to read the page must find its new position in RAM. What information must be updated?',
      'Put the three times on a time axis ending at now. Which event is furthest in the past?',
      'Trace a page from disk to RAM and back again. How much useful work happens between these transfers?',
    ],
    74: [
      'The compiler has identified the pieces of the expression. Has it checked their arrangement yet?',
      'Replace each bracketed name with a single character of the required kind, then read from left to right.',
      'The first value pushed becomes the left operand of the subtraction. Use its result in the multiplication.',
      'Compare the instructions needed for the original calculation with those needed to use its known result.',
    ],
    76: [
      'Pick the recipient first. Which part of its key pair is the sender allowed to obtain?',
      'Could the player use its decryption key to encrypt a new recording with that same method?',
      'Follow the message from its readable form through encryption. Which term names the data now in transit?',
      'What could the laboratories use afterwards as input to the same symmetric encryption method?',
    ],
    77: [
      'Readers need to check the timetable without being able to sign a timetable on behalf of the publisher.',
      'Imagine the council signed a notice containing a typo. Would this make its signature invalid?',
      'Think of the evidence a website operator can supply about its right to use a particular name.',
      'Which part of the key pair can a visitor receive and use to check the identity of the site?',
    ],
    78: [
      'Trace the booking from the app to the server. Separate the journey from what the server does on arrival.',
      'The certificate could be valid for a different shop. Which two names must match in this connection?',
      'The initial exchange gives the two ends key material for the session. How is it used for page data?',
      'Would a perfect copy of an inaccurate measurement make that measurement accurate?',
    ],
    80: [
      'Think of the units you want for the final total. Which edge value uses those units?',
      'Choose the node with the lowest known cost.',
      'Walk to A and then to B. Does the whole walk cost less than the initial value at B?',
      'Think of the whole cost. Include the estimated cost still to go.',
    ],
    81: [
      'Can the training program check a prediction for each fruit against an expert answer?',
      'The app has descriptions of songs but no list of correct groups. What can it discover by comparing tracks?',
      'A long route and a short one both reach the exit. How does the penalty help the robot choose between them?',
      'Would a set of fixed labels give the shop a travel time in minutes for each trip?',
    ],
    82: [
      'Each input has its own multiplier. Work out both contributions before combining them.',
      'Imagine keeping the same photos and pixels but removing the middle layers. What happens to depth?',
      'Which values can the training process change to reduce the difference between prediction and target?',
      'Imagine using the camera far from its training data. What can the learned weights already do?',
    ],
    84: [
      'Place the supplied colour and size under their parameter names. Which position is already occupied by the new object?',
      'Which side of an assignment would still exist on this object after the method has finished?',
      'Sketch a separate box for each lamp and record its own level in that box.',
      'Draw an arrow from each variable to its object. Does the assignment create another robot?',
    ],
    85: [
      'Imagine adding a number to the result of calling the getter. What must cross the method boundary?',
      'Read the expression from left to right. At what point should the function object become a number?',
      'Consider a subclass that defines a private field with the same spelling. How could the two fields coexist?',
      'Imagine removing the print call. Would the method supply a different value to its caller?',
    ],
    86: [
      'Trace a value far above the upper limit. Could the lower comparison alone let it through?',
      'Keep separate columns for the requested seat, the success flag and the seat that survives each step.',
      'Assume the validity check fails. Which options already changed the stored speed before that point?',
      'Underline each comparison symbol. Which boundary is missing its equality case?',
    ],
    88: [
      'Imagine swapping both arguments for another person and instrument. Which part of the fact stays fixed?',
      'Cover the relation name and give each comma-separated term a box of its own.',
      'Substitute the specific starting point and destination into the pattern without leaving any unknowns.',
      'Keep the requested colour fixed. Which position in the parentheses would change for another person?',
    ],
    89: [
      'A fact can stand alone. Which statement needs the knowledge base to establish something else first?',
      'Try marking the end of each statement. Does the conjunction create a new statement of its own?',
      'Split the rule at IF. Which side names the relationship being defined?',
      'Suppose the venue is free on Monday and the musicians on Tuesday. Which condition would reject that pairing?',
    ],
    90: [
      'Start with a completed fact for a particular person. Which term would you replace to search for other people?',
      'Scan once in the given order. Skip a fact only if its direction does not match.',
      'Make two lists, one for each predicate in the body. Which names appear in both?',
      'Try writing the first argument of each fact into both gaps in the goal. Does the resulting pair match?',
    ],
    92: [
      'Look at the instruction itself. Would changing the contents of memory affect a literal load?',
      'Follow the instruction to the cell it names. Does it tell you to treat the result as another address?',
      'Separate the base address and the offset. Which two values form the effective address?',
      'Imagine the loop moving to another row without rewriting the instruction. Which operation can follow that movement?',
    ],
    93: [
      'Number the table positions from zero and move your finger as each index instruction executes.',
      'Make two columns for the register and the equality result. Which column changes during the test?',
      'Draw a box for the accumulator and a separate box for memory. A later arithmetic operation changes which box?',
      'Before the last addition, read the memory cell again. Is its content still the starting value?',
    ],
    94: [
      'Trace the next instruction after the conditional jump, then stop as soon as execution reaches an END.',
      'Test the same instruction with a nonzero accumulator. Would it still transfer control to the label?',
      'If you reload the original memory location later, it must contain the new value. Which action makes that happen?',
      'Make a tally whenever execution enters the loop body. Include the pass that triggers the exit.',
    ],
  };

  const valid = (n,limit) => Number.isInteger(n) && n>=0 && n<limit;
  const text = value => typeof value==='string' && value.trim().length>0;
  const size = skill => skill>=24 ? 4 : skill===0 || skill===16 ? 9 : 16;
  const allowed = (skill,index,style) =>
    valid(skill,96) && valid(index,size(skill)) && valid(style,2) &&
    (skill<24 || (skill%4<3 && window.GuestNetworks?.skills?.includes(skill)));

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
    const alternative = skill<24 ? approach[skill] : skill<60 ?
      choiceHints[Math.floor(skill/4)-6][skill%4] : paperHints[skill]?.[index];
    if(style===1&&!text(alternative))return null;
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

;
'use strict';

// The picker only knows the public practice bank and the item to exclude.
// It never receives a profile, a result or the sender's answer.
window.ChallengePicker = (() => {
  function add(host,tag,cls,text) {
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!==undefined)node.textContent=text;
    host.append(node);
    return node;
  }

  function action(host,cls,caption) {
    const button=add(host,'button',cls,caption);
    button.type='button';
    return button;
  }

  function icon(host,shape) {
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg');
    const path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    path.setAttribute('d',shape);
    svg.append(path);
    host.prepend(svg);
  }

  function open({topics,skill,exclude,terms}) {
    const api=window.PeerQuestion;
    const choices=api.options(topics,skill,exclude);
    if(!choices.length)return null;
    const from=document.activeElement;
    const dialog=add(document.body,'dialog','challenge-picker');
    const top=add(dialog,'div','pick-heading');
    add(top,'h2','','Challenge a friend').id='pick-title';
    dialog.setAttribute('aria-labelledby','pick-title');
    const done=action(top,'small-btn','Done');
    done.autofocus=true;
    done.onclick=()=>dialog.close();

    const body=add(dialog,'div','pick-body');
    const card=add(body,'div','pick-preview');
    const line=add(card,'div','pick-line');
    const title=add(line,'strong');
    const swap=action(line,'pick-swap','Swap');
    swap.setAttribute('aria-label','Swap question');
    swap.hidden=choices.length===1;
    icon(swap,'M4 10a8 8 0 0 1 13-4l3 3M20 4v5h-5M20 14a8 8 0 0 1-13 4l-3-3M4 20v-5h5');
    const prompt=add(card,'p');
    prompt.setAttribute('aria-live','polite');
    const answers=add(card,'ol','pick-options');
    answers.type='A';
    answers.setAttribute('aria-label','Answer choices');
    const hints=add(body,'fieldset','pick-hints');
    add(hints,'legend','','Choose a hint');
    let pos=Math.floor(Math.random()*choices.length),style=0,revision=0;
    const texts=[0,1].map(n=>{
      const label=add(hints,'label');
      const radio=add(label,'input');
      radio.type='radio';
      radio.name='challenge-hint';
      radio.value=String(n);
      radio.checked=n===style;
      radio.onchange=()=>{
        if(!radio.checked)return;
        style=n;
        resetCopy();
      };
      return add(label,'span');
    });

    const bottom=add(dialog,'div','pick-bottom');
    const copy=action(bottom,'primary pick-copy');
    const caption=add(copy,'span','','Copy challenge link');
    icon(copy,'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7L12 5M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7L12 19');
    const status=add(bottom,'div','pick-status');
    status.setAttribute('role','status');
    const link=add(bottom,'input','pick-link');
    link.type='text';
    link.readOnly=true;
    link.hidden=true;
    link.setAttribute('aria-label','Challenge link');
    link.onclick=()=>link.select();
    add(bottom,'p','pick-privacy','Anyone with the link can open it. No names or scores are included.');

    function resetCopy() {
      revision++;
      copy.hidden=false;
      copy.removeAttribute('aria-disabled');
      caption.textContent='Copy challenge link';
      status.textContent='';
      link.hidden=true;
      link.value='';
    }
    function question(n) {
      return api.get(topics,skill,choices[pos],n);
    }
    function preview() {
      const row=question(0);
      answers.hidden=row.item.format!=='choice';
      // A skill name can give away the concept the recipient must identify.
      title.textContent=answers.hidden?row.name:topics[Math.floor(skill/4)].name;
      terms(prompt,row.item.prompt);
      answers.replaceChildren();
      if(!answers.hidden)for(const option of row.item.options)add(answers,'li','',option);
      texts.forEach((node,n)=>{node.textContent=question(n).hint;});
      resetCopy();
    }
    swap.onclick=()=>{
      pos=(pos+1)%choices.length;
      preview();
    };
    copy.onclick=async()=>{
      if(copy.hasAttribute('aria-disabled'))return;
      const current=revision;
      const url=api.url(question(style));
      copy.setAttribute('aria-disabled','true');
      try{
        await navigator.clipboard.writeText(url);
        if(current!==revision||!dialog.open)return;
        caption.textContent='Link copied';
        status.textContent='Challenge link copied.';
      }catch{
        if(current!==revision||!dialog.open)return;
        copy.hidden=true;
        status.textContent='Copy the selected link to share it.';
        link.value=url;
        link.hidden=false;
        link.focus({preventScroll:true});
        link.select();
      }finally{
        if(current===revision)copy.removeAttribute('aria-disabled');
      }
    };
    dialog.onclose=()=>{
      dialog.remove();
      if(from?.isConnected)from.focus({preventScroll:true});
    };
    preview();
    dialog.showModal();
    return dialog;
  }

  return Object.freeze({open});
})();

;
'use strict';

// Scheduling evidence belongs to the skill, not to a particular version of
// a student's homework. Only recorded, later checks can light these steps.
window.ReviewProgress = (() => {
  function node(parent,tag,cls,text) {
    const el=document.createElement(tag);
    el.className=cls;
    if(text!==undefined)el.textContent=text;
    parent.append(el);
    return el;
  }

  function steps(host,entry,when) {
    const bar=node(host,'div','review-steps');
    const count=entry.stage;
    const kept=count===3;
    const verified=entry.independent===3;
    const date=kept?'':when(entry.due);
    const label=kept ? verified?'3 checks without hints':'3 reviews passed' : count+' / 3 · '+(/^\d/.test(date)?'Next ':'')+date;
    const dots=node(bar,'span','review-dots');
    dots.setAttribute('aria-hidden','true');
    for(let i=0;i<3;i++)node(dots,'i',i<count?'is-lit':'');
    node(bar,'span',entry.status==='due'?'ready':'',label);
    if(kept)bar.classList.add('complete');
    return bar;
  }

  function result(host,entry,{right,when,follow,used}) {
    const note=node(host,'div','review-evidence');
    if(right&&entry.independent===3) {
      note.classList.add('achieved');
      node(note,'strong','','Remembered on three different days');
    } else if(right&&entry.assisted) {
      node(note,'span','','Your answer counts. Try a new question without a hint next time.');
    } else if(right&&entry.stage<3) {
      node(note,'span','',used===false?'You recalled it without a hint.':'Review passed.');
    }
    steps(note,entry,when);
    if(follow)node(note,'small','','Homework unchanged');
  }

  // The button never sends anything. The student previews a new item
  // before choosing whether to copy a public link.
  function challenge(host,open,label='Challenge a friend') {
    const b=node(host,'button','peer-offer');
    b.type='button';
    b.setAttribute('aria-haspopup','dialog');
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    path.setAttribute('d','M14 4h6v6M20 4 10 14M10 5H6q-2 0-2 2v11q0 2 2 2h11q2 0 2-2v-4');
    svg.append(path);b.append(svg);
    node(b,'span','',label);
    b.onclick=open;
  }
  return Object.freeze({steps,result,challenge});
})();

;
'use strict';

// Keep only public item references, newest first. A mark is independent of
// answers, submission versions, review dates and card self-ratings.
window.StudyMarks = (() => {
  const map = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const valid = (n,size) => Number.isInteger(n) && n >= 0 && n < size;
  const cardSizes = [4,4,3,5,4,4];
  const studioLimit = 64;

  function reference(value) {
    if (!map(value) || !Object.hasOwn(value,'kind') || !Object.hasOwn(value,'id')) return;
    const {kind,id} = value;
    const index = Object.hasOwn(value,'index') ? value.index : undefined;
    const networks = window.GuestRecall?.networks;
    if (kind === 'card' && ((valid(id,54) && id%10 < cardSizes[Math.floor(id/10)]) ||
        networks?.cards.includes(id))) {
      return {kind,id};
    }
    if (kind === 'practice' && ((valid(id,24) && valid(index,id === 0 || id === 16 ? 9 : 16)) ||
        (networks?.skills.includes(id) && valid(index,4)))) {
      return {kind,id,index};
    }
    if (kind === 'warmup' && valid(id,8) && valid(index,4)) return {kind,id,index};
    if ((kind === 'beat' || kind === 'exam') && valid(id,18)) return {kind,id};
    if (kind === 'lab' && valid(id,4)) return {kind,id};
    if (kind === 'studio' && window.StudioLog?.valid(id)) return {kind,id};
    if (typeof id !== 'string' || !window.WeekOne?.items.some(q => q.id === id)) return;
    if (kind === 'homework') return {kind,id};
    if (kind === 'follow' && valid(index,window.GuestTransfer?.items[id]?.length)) {
      return {kind,id,index};
    }
  }

  const same = (a,b) => a.kind === b.kind && a.id === b.id && a.index === b.index;
  const saved = state => map(state) && Object.hasOwn(state,'marks') && Array.isArray(state.marks)
    ? state.marks : [];
  function list(state) {
    // Studio has its own cap. It cannot displace a bank item or homework.
    let studio = 0;
    const seen = new Set(), rows = [];
    for (const raw of saved(state)) {
      if (studio === studioLimit && raw?.kind === 'studio') continue;
      const item = reference(raw);
      if (!item) continue;
      const key = item.kind+'/'+item.id+'/'+(item.index ?? '');
      if (seen.has(key)) continue;
      seen.add(key);
      if (item.kind === 'studio') studio++;
      rows.push(item);
    }
    return rows;
  }

  function has(state,ref) {
    const item = reference(ref);
    // Called for each visible row. Do not rebuild the entire list per button.
    const rows = saved(state);
    return !!item && rows.some((raw,i) => {
      if (raw?.kind !== item.kind || raw.id !== item.id) return false;
      const row = reference(raw);
      if (!row || !same(row,item)) return false;
      if (i < studioLimit || item.kind !== 'studio') return true;
      // A malformed local profile may contain more references than will
      // survive import. Do not show an overflow entry as already saved.
      let count = 0;
      for (let j=0; j<i; j++) {
        if (rows[j]?.kind === 'studio' && ++count === studioLimit) {
          return list(state).some(clean=>same(clean,item));
        }
      }
      return true;
    });
  }

  function toggle(state,ref,full) {
    const item = reference(ref);
    if (!map(state) || !item) return false;
    const rows = list(state);
    const pos = rows.findIndex(row => same(row,item));
    if (pos < 0 && item.kind === 'studio' && rows.filter(r=>r.kind==='studio').length === studioLimit) {
      full?.(studioLimit);
      return false;
    }
    if (pos < 0) rows.unshift(item);
    else rows.splice(pos,1);
    if (rows.length) state.marks = rows;
    else delete state.marks;
    return true;
  }

  return Object.freeze({list,has,toggle});
})();

;
'use strict';

// All actions work on references to the bundled material. A bookmark never
// contains an answer, a question body, an account code or a grade.
window.SavedShelf = (() => {
  function add(host,tag,cls,text) {
    const el=document.createElement(tag);
    el.className=cls;
    if(text!=null)el.textContent=text;
    host.append(el);
    return el;
  }
  function icon(host) {
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(ns,'path');
    path.setAttribute('d','M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-4.6Z');
    svg.append(path);
    host.append(svg);
  }
  function controls(state,save,alert) {
    const model=window.StudyMarks;
    const has=ref=>model.has(state,ref);
    function change(ref){
      const before=state.marks;
      if(!model.toggle(state,ref,limit=>alert('You have saved '+limit+' Studio questions. Remove one from Saved to add another.')))return false;
      try{if(save())return true;}catch{}
      if(before===undefined)delete state.marks;
      else state.marks=before;
      alert('Could not save this change. Check your profile and try again.');
      return false;
    }
    function mount(host,ref,{compact=false,label='',after}={}){
      const b=add(host,'button','save-mark'+(compact?' compact':''));
      b.type='button';
      icon(b);
      const text=compact?null:add(b,'span','');
      function update(){
        const saved=has(ref);
        const action=saved?'Remove from Saved':'Save for later';
        b.title=action;
        b.setAttribute('aria-label',action+(label?' · '+label:''));
        b.setAttribute('aria-pressed',String(saved));
        if(text)text.textContent=saved?'Saved':'Save';
      }
      update();
      b.onclick=()=>{
        if(!b.isConnected||!change(ref))return;
        update();
        after?.(ref);
      };
      return b;
    }
    return {mount,has,change};
  }

  function render(host,{items,marks,open,update,filter='all',select}){
    const section=add(host,'section','saved-shelf');
    section.setAttribute('aria-label','Saved for later');
    const lead=add(section,'div','shelf-lead');
    const title=add(lead,'h2','','Saved for later');
    title.tabIndex=-1;
    const fields={all:'All',questions:'Questions',card:'Flashcards',homework:'Homework',lab:'Labs'};
    const group=r=>['practice','follow','warmup','beat','exam','studio'].includes(r.kind)?'questions':r.kind;
    const groups=new Set(items.map(group));
    let kind=groups.has(filter)&&groups.size>1?filter:'all';
    const picker=add(lead,'select','shelf-filter');
    picker.setAttribute('aria-label','Filter saved items');
    for(const [value,name] of Object.entries(fields)){
      if(value!=='all'&&!groups.has(value))continue;
      const option=add(picker,'option','',name);
      option.value=value;
    }
    picker.value=kind;
    picker.hidden=groups.size<2;
    const message=add(section,'div','shelf-change');
    message.setAttribute('role','status');
    const list=add(section,'div','shelf-list');
    function draw(){
      list.replaceChildren();
      const visible=items.filter(r=>marks.has(r.ref)&&(kind==='all'||group(r)===kind));
      if(!visible.length){
        const empty=add(list,'div','shelf-empty');
        icon(empty);
        add(empty,'strong','',kind==='all'?'Nothing saved yet':'No saved '+fields[kind].toLowerCase());
        add(empty,'p','','Use the bookmark on a question, flashcard or lab to keep it here.');
      }
      for(const item of visible){
        const row=add(list,'article','shelf-item');
        const content=add(row,'button','shelf-open');
        content.type='button';
        content.onclick=()=>open(item.ref);
        const tag=add(content,'span','shelf-meta',item.type+' · '+item.topic);
        tag.title=item.topic;
        const preview=add(content,'span','shelf-preview',item.prompt);
        window.ExamLayout?.preview(preview);
        const label=add(content,'span','shelf-go',item.action);
        label.setAttribute('aria-hidden','true');
        content.setAttribute('aria-label',item.action+' · '+tag.textContent+' · '+item.prompt);
        marks.mount(row,item.ref,{compact:true,label:item.topic,after:()=>{
          message.replaceChildren();
          add(message,'span','','Removed from Saved');
          const undo=add(message,'button','','Undo');
          undo.type='button';
          undo.onclick=()=>{
            if(!undo.isConnected||!marks.change(item.ref))return;
            message.replaceChildren();
            draw();
            update();
            title.focus({preventScroll:true});
          };
          draw();
          update();
          undo.focus({preventScroll:true});
        }});
      }
    }
    picker.onchange=()=>{
      kind=picker.value;
      select(kind);
      draw();
    };
    draw();
  }
  return Object.freeze({controls,render});
})();

;
'use strict';

window.WeekInsight = (() => {
  const date = (day,format) => new Date(day*86400000).toLocaleDateString('en-GB',{...format,timeZone:'UTC'});
  const stamp = day => date(day,{day:'numeric',month:'short'});
  const weekday = day => date(day,{weekday:'short'});

  function skillName(row,topics) {
    if (!Number.isInteger(row?.index) || row.index<0 || typeof row.correct!=='boolean') return;
    if (Number.isInteger(row.id) && row.id>=0) {
      const skill = topics[Math.floor(row.id/4)]?.skills[row.id%4];
      if (skill?.items[row.index]) return skill.name;
    } else if (typeof row.id==='string' && window.GuestTransfer?.items[row.id]?.[row.index]) {
      return window.WeekOne?.items.find(q=>q.id===row.id)?.topic;
    }
  }

  // Use the same seven Shanghai dates as the calendar. A completed day
  // without a saved round counts for attendance only, never as a zero.
  function summary({state,today,topics}) {
    const days = [], attempts = [];
    const latest = new Map();
    let rounds=0, gain=null;
    for (let day=today-6; day<=today; day++) {
      const daily = state.days.includes(day);
      const id = state.goalCards?.[day];
      const card = Number.isInteger(id) && id>=0 && !!topics[Math.floor(id/10)]?.cards[id%10];
      days.push({day,daily,card});
      const log = state.logs?.[day];
      if (!daily || !Array.isArray(log) || !log.length || log.length>3 ||
          (log.length<3 && log[0]?.total!==log.length) || new Set(log.map(r=>r?.id)).size!==log.length ||
          !log.every(r=>skillName(r,topics))) continue;
      rounds++;
      for (const row of log) {
        const prior = latest.get(row.id);
        // Do not infer independent recall from a missing flag on legacy records.
        if (prior && prior.index!==row.index && row.correct && row.hintUsed===false &&
            (!prior.correct || prior.hintUsed===true)) {
          gain={skill:skillName(row,topics),from:prior.day,to:day,helped:prior.correct};
        }
        latest.set(row.id,{...row,day});
        attempts.push(row);
      }
    }
    const right = attempts.filter(r=>r.correct);
    const solo = right.filter(r=>r.hintUsed===false).length;
    const helped = right.filter(r=>r.hintUsed===true).length;
    return {days,active:days.filter(d=>d.daily||d.card).length,rounds,attempts:attempts.length,
      missing:days.filter(d=>d.daily).length-rounds,correct:right.length,solo,helped,
      unknown:right.length-solo-helped,gain};
  }

  function next({state,today,topics,upcoming,daily,card,review,practice,suggestion,change}) {
    const first = upcoming?.find(row=>Number.isInteger(row.due));
    if (daily && !state.days.includes(today)) {
      return {label:state.sessions?.daily?.day===today?'Continue daily three':'Start daily three',go:daily};
    }
    if (card) return {label:'Review one flashcard',go:card};
    if (suggestion) return suggestion;
    if (first && review) {
      const when = first.due<=today?'Ready now':first.due===today+1?'Tomorrow':stamp(first.due);
      return {note:when+' · '+first.name,label:'Open Mistakes',go:review};
    }
    // Attendance spans the whole profile. Suggest practice only from
    // the selected track, preserving absolute topic IDs on return.
    const inTrack = i => window.GuestNetworks?.inChapter?.(state,i) ??
      (i<6 ? 1 : i<15 ? 2 : 3) === (state.chapter || 1);
    const topic = topics.findIndex((t,i)=>inTrack(i) && t.skills.some((_,j)=>!state.passed?.[i*4+j]&&
      !window.GuestRecall?.mastered?.(state,i*4+j)));
    const active=topics.findIndex((t,i)=>inTrack(i)&&t.skills.some((_,j)=>!window.GuestRecall?.mastered?.(state,i*4+j)));
    if (active<0 && change) return {label:'Choose a topic',go:change};
    const index = topic<0 ? Math.max(0,active) : topic;
    return {label:'Practise '+topics[index].name,go:()=>practice(index)};
  }

  function add(host,tag,cls,text) {
    const node=document.createElement(tag);
    if (cls) node.className=cls;
    if (text!==undefined) node.textContent=text;
    host.append(node);
    return node;
  }

  function plant(host,{day,daily,card},today) {
    const slot=add(host,'div','insight-plant');
    const status=daily&&card?'Both goals':daily?'Daily three':card?'Flashcard':'No goals';
    slot.setAttribute('role','img');
    slot.setAttribute('aria-label',stamp(day)+', '+status);
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 48 60');
    svg.setAttribute('aria-hidden','true');
    slot.append(svg);
    function path(d,fill) {
      const shape=document.createElementNS(svg.namespaceURI,'path');
      shape.setAttribute('fill',fill);
      shape.setAttribute('d',d);
      svg.append(shape);
    }
    const bloom=daily&&card;
    if (daily||card) {
      path(bloom?'M22 51V16h4v35Z':'M22 51V35h4v16Z','#166b4e');
      path('M24 43Q7 43 5 26Q21 24 24 43','#47a16c');
      path('M24 39Q23 22 43 21Q41 37 24 39','#23885b');
      if (bloom) {
        path('M18 10a6 6 0 1 1 12 0a6 6 0 1 1 4 11a6 6 0 1 1-10 6a6 6 0 1 1-10-6a6 6 0 1 1 4-11Z','#ffb73d');
        path('M18 17a6 6 0 1 0 12 0a6 6 0 1 0-12 0Z','#fff7cc');
      }
    }
    path('M5 54Q8 44 18 46Q31 37 43 54Z',daily||card?'#9b6944':'#c2d9c7');
    path('M5 54Q8 44 18 46Q24 46 28 54Z',daily||card?'#c99160':'#d2e3d3');
    add(slot,'span','',day===today?'Today':weekday(day));
  }

  function open(options) {
    const info=summary(options), {today}=options;
    const dialog=add(document.body,'dialog','week-insight');
    const head=add(dialog,'div','insight-head');
    const title=add(head,'div');
    add(title,'h2','','Your week').id='insight-title';
    dialog.setAttribute('aria-labelledby','insight-title');
    add(title,'span','',stamp(today-6)+' – '+stamp(today));
    const done=add(head,'button','small-btn','Done');
    done.type='button';
    done.autofocus=true;
    done.onclick=()=>dialog.close();
    const body=add(dialog,'div','insight-body');
    const garden=add(body,'div','insight-garden');
    add(garden,'strong','',info.active?'Active on '+info.active+' of 7 days':'Grow a new sprout');
    const strip=add(garden,'div','insight-strip');
    info.days.forEach(d=>plant(strip,d,today));
    add(garden,'p','','One goal to sprout. Two to bloom.');
    if (info.rounds) {
      const score=add(body,'div','insight-score');
      add(score,'strong','',info.attempts===info.rounds*3?'Daily three':'Daily practice');
      add(score,'strong','',info.correct+' / '+info.attempts+' correct');
      const detail=[];
      if (info.solo) detail.push(info.solo+(info.solo===1?' without a hint':' without hints'));
      if (info.helped) detail.push(info.helped+(info.helped===1?' with a hint':' with hints'));
      add(body,'p','',['First tries',...detail].join(' · '));
      if (info.unknown) add(body,'p','','Hint use unknown for '+info.unknown+' correct '+(info.unknown===1?'answer.':'answers.'));
    }
    if (info.missing) {
      add(body,'p','',info.missing+(info.missing===1?' round has':' rounds have')+' no saved results.');
    } else if (!info.rounds) {
      add(body,'p','','Finish Daily three to see your first attempts here.');
    }
    if (info.gain) {
      const {skill,from,to,helped}=info.gain;
      const gain=add(body,'div','insight-gain');
      add(gain,'strong','',skill);
      add(gain,'p','','You '+(helped?'used a hint':'missed one')+' on '+weekday(from)+'. '+
        (to===today?'Today':'On '+weekday(to))+' you solved a new question without '+(helped?'one.':'a hint.'));
    }
    const action=next(options);
    const cta=add(body,'div','insight-next');
    if (action.note) add(cta,'strong','',action.note);
    const go=add(cta,'button','primary',action.label);
    go.type='button';
    go.onclick=()=>{
      if (!dialog.open) return;
      dialog.close();
      action.go();
    };
    dialog.onclose=()=>dialog.remove();
    dialog.showModal();
    return dialog;
  }
  return Object.freeze({open,summary,next});
})();

;
'use strict';

// Optional work after the two daily goals. The same recommendation powers
// Today and Your week. Existing activities own marking and persistence.
window.NextReview=(()=>{
  const count=(n,word)=>n+' '+word+(n===1?'':'s');
  const byDay=(a,b)=>a.due-b.due;
  function choices(state,today){
    // A retry becomes an extra suggestion the next study day. Same-day
    // attempts can still be retried directly from the mistake book.
    if(state.chapter===2||state.chapter===3){
      const network=state.chapter===2;
      const item=(network?window.NetworkExplain:window.G12Recall)?.ready(state,today);
      return item?[{type:network?'network':'example',item,due:item.day+1,
        label:network?'Explain it again':'Retry one short answer',name:item.name}]:[];
    }
    // Only dated, local Chapter 1 exercises have enough information for
    // this recommendation. A class post must be checked before use.
    const rows=[];
    for(const item of window.CasePractice.misses(state)){
      if(item.corrected||item.day>=today)continue;
      const ref=window.CasePractice.describe({kind:item.mode,id:item.id});
      rows.push({type:'case',item,due:item.day+1,label:'Retry '+ref.type,name:ref.topic});
    }
    for(const item of window.CSLab.misses(state)){
      if(item.correct||item.day>=today)continue;
      const ref=window.CSLab.describe({kind:'lab',id:item.id});
      rows.push({type:'lab',item,due:item.day+1,label:'Revisit CS Lab',name:ref.topic});
    }
    return rows.sort(byDay);
  }

  function pick({state,today,current,skills,deck,skillName,cardName,course}){
    const sessions=state.sessions||{};
    // One shared slot per activity. Never displace a scheduled set containing
    // another course. It can still be completed from the account-wide book.
    for(const type of ['scheduled','review','extra']){
      const p=sessions[type];
      if(p?.day!==today||!p.ids?.length||!p.ids.every(current))continue;
      const id=p.ids[p.pos];
      if(id===undefined)continue;
      const label=type==='extra'?'Resume extra practice':'Resume review';
      return {type,label,name:skillName(id)};
    }
    if(!sessions.scheduled&&skills.length){
      return {type:'scheduled',label:'Review '+count(skills.length,'question'),name:skillName(skills[0])};
    }
    const {paused,ready,apply}=deck;
    if(paused){
      const remaining=paused.ids.length-paused.pos;
      return {type:'cards',label:'Resume '+count(remaining,'flashcard'),name:cardName(paused.ids[paused.pos])};
    }
    if(apply&&apply.day===today&&!apply.results.length){
      return {type:'apply',label:'Finish one question',name:skillName(apply.ids[0])};
    }
    const options=choices(state,today);
    const review=window.ReviewSets?.ready(state,today,course);
    if(review)options.push(review);
    if(ready.length){
      const id=ready[0];
      // Legacy Again ratings have no date. Keep them available without
      // claiming to know when a student first missed them.
      const due=window.GuestCards.entry(state,id)?.due??today;
      options.push({type:'cards',due,label:'Review '+count(Math.min(ready.length,4),'flashcard'),name:cardName(id)});
    }
    return options.sort(byDay)[0]??null;
  }
  return Object.freeze({pick});
})();

;
'use strict';

// The client already owns the mistake book, hint history and flashcard ratings.
// Choose skills only. GuestRecall owns the 1/3/7-day clock and variant rotation.
window.PersonalReview=(()=>{
  const topic=id=>Math.floor(id/4);
  const current=(state,id)=>Number.isInteger(id)&&id>=0&&
    (id<24||window.GuestRecall.networks?.skills.includes(id))&&
    (window.GuestNetworks?.inChapter(state,topic(id))??id<24);

  function misses(state,id,optional=false){
    const rows=state.skillMisses?.[id];
    if(!Array.isArray(rows))return 0;
    const limit=id>=24?4:id===0||id===16?9:16;
    return new Set(rows.slice(0,limit).filter(m=>m?.corrected===false&&
      Number.isInteger(m.index)&&m.index>=0&&m.index<limit&&
      Number.isInteger(m.via)&&m.via>0&&m.via<16&&(!optional||(m.via&12))).map(m=>m.index)).size;
  }
  const missed=n=>n>1?n+' open mistakes':'Missed question';
  function scheduled(state,today,row){
    const {id,due}=row;
    const n=misses(state,id);
    if(row.assisted)return {id,reason:'Used a hint',priority:2};
    if(n&&row.stage===0)return {id,reason:missed(n),priority:Math.min(n,2)};
    return {id,reason:due<today?'Review overdue':'Review due',priority:0};
  }
  function order(state,today,rows){
    // Give a difficult item at most two days' head start. Older reviews
    // eventually take precedence. Keep homework transfers in their own order.
    const work=[],skills=[];
    for(const row of rows){
      if(Number.isInteger(row.id))skills.push({row,rank:row.due-scheduled(state,today,row).priority});
      else work.push(row);
    }
    skills.sort((a,b)=>a.rank-b.rank||a.row.due-b.row.due);
    return work.concat(skills.map(s=>s.row));
  }

  function recent(state,today){
    const last=new Map();
    if(!Array.isArray(state.days))return last;
    for(let day=today;day>=today-6;day--){
      if(!state.days.includes(day))continue;
      const rows=state.logs?.[day];
      if(!window.PaperFocus.complete(rows))break;
      for(const r of rows)if(!last.has(r.id))last.set(r.id,{day,helped:r.correct&&r.hintUsed===true});
    }
    return last;
  }
  function suggestions(state,today,pool){
    const last=recent(state,today),recall=window.GuestRecall;
    const active=new Set(recall.queue(state,today).filter(r=>r.status!=='kept').map(r=>r.id));
    const options=[];
    for(const id of pool){
      if(!current(state,id)||active.has(id)||recall.mastered(state,id))continue;
      const cards=window.GoalCard.cardsFor(id);
      if(cards.includes(state.goalCards?.[today]))continue;
      const attempt=last.get(id);
      if(attempt?.day===today)continue;
      if(attempt?.helped){
        options.push({id,reason:'Used a hint',priority:3,day:attempt.day});
        continue;
      }
      // Extra and shared questions can leave a miss without a dated review.
      // A subsequent independent pass on any variant retires that suggestion.
      const n=misses(state,id,true);
      if(n&&!recall.wins(state,id).length){
        options.push({id,reason:missed(n),priority:Math.min(n,2),day:today});
        continue;
      }
      // Only an explicit, dated Again rating can suggest a matching exercise.
      // A more recent daily attempt supersedes it, even on another variant.
      const again=cards.map(card=>window.GuestCards.entry(state,card))
        .filter(c=>c&&!c.known&&c.due<=today&&(!attempt||c.day>attempt.day))
        .sort((a,b)=>a.due-b.due)[0];
      if(again)options.push({id,reason:'Marked Again',priority:0,day:again.due});
    }
    return options.sort((a,b)=>b.priority-a.priority||a.day-b.day);
  }

  function personalise({state,today,ids,due,pool,pick,skip}){
    // ids is the temporary plan, never the stored daily session. Reserve
    // one ordinary rotation slot and every teacher choice and due review.
    if(ids.length!==3||state.sessions?.daily?.day===today||state.days?.includes(today))return;
    const free=ids.filter(id=>Number.isInteger(id)&&!due.includes(id)&&id!==pick);
    if(free.length<2)return;
    for(const {id} of suggestions(state,today,pool)){
      if(id===skip||id===pick||due.includes(id))continue;
      if(ids.includes(id))return;
      // Preserve the G12 mix of programming and Paper 3. Replace the same
      // topic first to avoid presenting two closely related prompts.
      const match=ids.find(other=>topic(other)===topic(id));
      const replace=match??free.findLast(other=>(other>=84)===(id>=84));
      if(!free.includes(replace))continue;
      ids[ids.indexOf(replace)]=id;
      return;
    }
  }

  function focus(state,today,ids){
    const review=window.GuestRecall.queue(state,today).filter(r=>r.status==='due'&&
      ids.includes(r.id)&&current(state,r.id)&&!window.GuestRecall.mastered(state,r.id));
    const first=order(state,today,review)[0];
    const choice=first?scheduled(state,today,first):suggestions(state,today,ids)[0];
    return choice?{id:choice.id,reason:choice.reason}:null;
  }
  return Object.freeze({order,personalise,focus});
})();

;
'use strict';

// Submitted Week 1 answers only. An exact numerical match is a clue for
// discussion. It cannot establish which method the learner actually used.
window.AnswerPatterns = (() => {
  const week = window.WeekOne;
  const rules = new Map();
  const reverse = text => [...text].reverse().join('');
  const bits = n => n.toString(2).padStart(8,'0');

  for (const {id,answer} of week.items) {
    const matches = new Map();
    rules.set(id,matches);
    function add(value,key,label,student,teacher) {
      const result = week.normalise(id,String(value));
      if (result === null || result === answer) return;
      // Suppress collisions, even if a third rule has the same result.
      matches.set(result, matches.has(result) ? null : Object.freeze({key,label,student,teacher}));
    }
    switch (id) {
      case 's24_13_q1_a':
        add(Number(answer)/1024*1000, 'decimal-kb', 'Decimal kilobytes',
          'This matches a conversion using 1,000 bytes per unit. The “i” in KiB signals a power of two.',
          'How many bytes make one kB and one KiB? Which unit is printed here?');
        add(Number(answer)*8, 'bit-count', 'Size in bits',
          'This matches the size in bits. Check the requested unit and group eight bits into each byte.',
          'What changes when the same file size is expressed in bits and then in bytes?');
        break;
      case 'w22_13_q9_a_i': {
        const byte = bits(parseInt(answer,16));
        add(reverse(answer), 'swapped-groups', 'Hex digits swapped',
          'The two hex digits are in reverse order. The first four bits give the left digit.',
          'Which four bits contribute to the sixteens place?');
        add(parseInt(reverse(byte),2).toString(16).padStart(2,'0'), 'reversed-byte', 'Byte read backwards',
          'This matches reading all eight bits from right to left. Split the byte first, then use weights 8, 4, 2, 1 in each half.',
          'Where does the highest weight go in each four-bit group?');
        break;
      }
      case 'w23_12_q3_b_ii':
        add(parseInt(answer,16), 'whole-word', 'BCD read as one binary value',
          'This matches the value of the entire binary word. In BCD, each four-bit group gives one decimal digit.',
          'Where do the weights 8, 4, 2, 1 restart in BCD?');
        add(reverse(answer), 'reversed-bcd', 'BCD digits reversed',
          'The decimal digits are in reverse order. Keep the four-bit groups in their original order.',
          'Which group represents the hundreds digit?');
        break;
      case 's25_12_q2_a': {
        const decimal = String(parseInt(answer,2));
        const packed = [...decimal].map(d=>Number(d).toString(2).padStart(4,'0')).join('');
        add(packed, 'packed-bcd', 'BCD encoding',
          'This matches a separate four-bit code for each digit. Use one set of binary place values for the whole number.',
          'How does the value of the leftmost group change between BCD and unsigned binary?');
        add(reverse(answer), 'reversed-register', 'Register read backwards',
          'The 12 bits are in reverse order. Label the rightmost position 1 and double the weight at each step to the left.',
          'Which end holds the units bit? What does the last bit tell you about an even number?');
        add(answer.replace(/^0+/,'').padEnd(answer.length,'0'), 'right-padding', 'Zeros on the right',
          'The digits match a value padded on the right. Each extra zero on the right doubles the value.',
          'Where can we add zeros to an unsigned value without changing it?');
        break;
      }
      case 's22_11_q1_b':
      case 's23_12_q4_b': {
        const twos = id === 's22_11_q1_b';
        const magnitude = (twos ? 256 : 255)-parseInt(answer,2);
        add(bits(magnitude), 'positive-word', 'Positive magnitude',
          'This matches the positive value. Start there, then apply the requested complement rule to all eight bits.',
          'What should the leading bit be for a negative value?');
        add(bits(128+magnitude), 'sign-magnitude', 'Sign and magnitude',
          'This matches a sign bit followed by the positive magnitude. In a complement representation, the other bits change too.',
          'Which bits change when we switch from a positive number to its complement representation?');
        if (twos) {
          add(bits(255-magnitude), 'ones-word', 'One’s complement pattern',
            'This matches the inverted bits. For two’s complement, add one and follow the carry.',
            'After inverting the bits, where does the carry stop when we add one?');
        } else {
          add(bits(256-magnitude), 'twos-word', 'Two’s complement pattern',
            'This matches the inverted bits plus one. For one’s complement, stop after inverting all eight bits.',
            'At which step do the two complement methods diverge?');
        }
        break;
      }
      case 's26_13_q6_c':
        add(-Number(answer), 'negative-sign', 'Negative sign on a positive value',
          'The magnitude matches. A leading zero in two’s complement means the value is non-negative.',
          'Which bit decides the sign in a 12-bit register?');
        add(Number(answer)%256, 'low-byte', 'Low eight bits',
          'This matches the last eight bits alone. Include the contributions of the leftmost four positions.',
          'What is the weight of the first position to the left of the low byte?');
        break;
      case 'w25_11_q1_a_iii':
        add(4096+Number(answer), 'unsigned-word', 'Unsigned value',
          'This matches an unsigned reading. The leftmost bit in 12-bit two’s complement has weight −2,048.',
          'How does the leading bit’s weight change when we switch from unsigned to two’s complement?');
        add(-Number(answer), 'magnitude-only', 'Magnitude without the sign',
          'The magnitude matches. Read the leading bit of the original register to decide which sign to use.',
          'After finding the magnitude, which bit tells us whether to use a minus sign?');
        add(Number(answer)+1, 'ones-reading', 'One’s complement value',
          'This matches the negative of the inverted bits. In two’s complement, add one to the inverted bits to find the magnitude.',
          'How do we recover the magnitude after inverting a negative two’s complement word?');
        break;
    }
  }

  function diagnose(id,raw) {
    const matches = rules.get(id);
    if (!matches) return null;
    return matches.get(week.normalise(id,raw)) ?? null;
  }
  return Object.freeze({diagnose});
})();

;
'use strict';

// Version 1 uses the public WeekOne order. Keep these positions stable for
// existing links. Projector steps stop before the final answer is revealed.
window.Warmup = (() => {
  const bits = (n,width) => n.toString(2).padStart(width,'0');
  const group = word => word.match(/..../g).join(' ');
  const places = n => [...bits(n,12)].flatMap((bit,i)=>bit==='1'?[2**(11-i)]:[]).join(' + ');

  function storage([size,working]) {
    const answer = String(size*1024);
    return {
      prompt:`A file takes up ${size} KiB. How many bytes does it contain?`,
      format:'denary',unit:'bytes',answer,
      hint:'The Ki prefix means a power of two. Start with the number of bytes in one KiB.',
      steps:['1 KiB contains 2¹⁰ bytes, which is 1,024 bytes.',working],
      explanation:`${working} This gives ${answer} bytes.`
    };
  }

  function hex(n) {
    const word = bits(n,8);
    const answer = n.toString(16).toUpperCase().padStart(2,'0');
    const parts = group(word).split(' ');
    const read = (part,i) => {
      const decimal = parseInt(part,2);
      return part+' gives '+decimal+(decimal>9?' ('+answer[i]+')':'');
    };
    return {
      prompt:`Write the byte ${group(word)} as two hexadecimal digits.`,
      format:'hex',unit:'2 hex digits',answer,
      hint:'Each hexadecimal digit represents four bits. Keep both digits, even if one is zero.',
      steps:['Use the weights 8, 4, 2, 1 within each group.',
        `The left group ${parts[0]} gives ${n>>4} in denary. Work out the right group.`,
        'Map values 10 to 15 to A through F, then write the left digit first.'],
      explanation:parts.map(read).join(' and ')+'. Together they give '+answer+'.'
    };
  }

  function bcd(n) {
    const digits = [...String(n)];
    const parts = digits.map(d=>bits(Number(d),4));
    return {
      prompt:`A display stores ${parts.join(' ')} in 8421 BCD. What denary number does it show?`,
      format:'denary',unit:'denary',answer:String(n),
      hint:'Each group of four bits represents one decimal digit.',
      steps:[`Read the first group with weights 8, 4, 2 and 1. ${parts[0]} gives ${digits[0]}.`,
        'Restart the weights at 8 for each group. Keep a zero wherever a group contains four zeros.'],
      explanation:parts.map((part,i)=>part+' gives '+digits[i]).join(', ')+'. The display reads '+n+'.'
    };
  }

  function unsigned(n) {
    const answer = bits(n,12);
    const largest = 2**Math.floor(Math.log2(n));
    return {
      prompt:`Store denary ${n} in a 12-bit unsigned register. Write all twelve bits.`,
      format:'binary',unit:'12 bits',answer,
      hint:'Find the highest power of two that fits. Put zeros to its left.',
      steps:[`Set the ${largest} position to 1. That leaves ${n-largest}.`,
        'Fill the remaining positions, then check that you have three groups of four bits.'],
      explanation:`Use the place value${n===largest?'':'s'} ${places(n)}. With leading zeros the register holds ${group(answer)}.`
    };
  }

  function encode(n,twos) {
    const positive = group(bits(n,8));
    const inverted = bits(255-n,8);
    const answer = twos?bits(256-n,8):inverted;
    const steps = [`Write +${n} in eight bits as ${positive}.`];
    if (twos) steps.push(`Flip every bit to get ${group(inverted)}.`,'Add 1 at the right. Carry across any run of ones.');
    else steps.push('Swap every 0 and 1 in all eight positions. Stop after this inversion.');
    return {
      prompt:`Write −${n} in 8-bit ${twos?'two’s':'one’s'} complement.`,
      format:'binary',unit:'8 bits',answer,
      hint:twos?'Write the positive magnitude, flip all eight bits, then add one.':
        'Write the positive magnitude using eight bits, then flip each bit once.',
      steps,
      explanation:`Flip the bits of ${positive} to get ${group(inverted)}.`+
        (twos?` Adding 1 gives ${group(answer)}.`:' This is the one’s complement value.')
    };
  }

  function signed(n) {
    const word = group(bits(n<0?4096+n:n,12));
    const flipped = n<0?group(bits(-n-1,12)):null;
    return {
      prompt:`A 12-bit two’s complement register holds ${word}. What is its denary value?`,
      format:'denary',unit:'denary',answer:String(n),
      hint:'Start with the leftmost bit. Decide whether the number is negative.',
      steps:n<0?['The leading 1 means the value is negative.',`Flip all twelve bits to get ${flipped}.`,
        'Add 1 to find the magnitude, then apply the negative sign.']:
        ['The leading 0 means the value is non-negative. Read the other bits directly.',
          `Add the place values of the ones (${places(n)}).`],
      explanation:n<0?`Flip the bits to get ${flipped}. Add 1 for a magnitude of ${-n}. The leading 1 means the result is −${-n}.`:
        `The leading 0 means the number is non-negative. The ones give ${places(n)} = ${n}.`
    };
  }

  const items = [
    [[5,'Split 5 × 1,024 into 5,000 + 120.'],[0.125,'One eighth of a KiB is 1,024 ÷ 8.'],
      [0.75,'Three quarters of a KiB is 1,024 − 256.'],[1.25,'One and a quarter KiB is 1,024 + 256.']].map(storage),
    [0x0B,0xD0,0x4E,0xA5].map(hex),
    [409,650,881,216].map(bcd),
    [17,64,129,264].map(unsigned),
    [1,7,16,22].map(n=>encode(n,true)),
    [14,23,32,33].map(n=>encode(n,false)),
    [6,19,40,68].map(signed),
    [-1,-4,-9,-18].map(signed)
  ];
  for (const row of items) {
    for (const item of row) {
      Object.freeze(item.steps);
      Object.freeze(item);
    }
    Object.freeze(row);
  }

  function url(q,variant) {
    if (!Number.isInteger(q)||q<0||q>=items.length||
        !Number.isInteger(variant)||variant<0||variant>=items[q].length) return null;
    return 'https://haoni0818.github.io/cs-learning-platform/#warmup/1/'+(q+1)+'/'+(variant+1);
  }

  function parse(hash) {
    if (typeof hash!=='string') return null;
    const match = /^#warmup\/1\/([1-8])\/([1-4])$/.exec(hash);
    return match?{q:Number(match[1])-1,variant:Number(match[2])-1}:null;
  }
  return Object.freeze({items:Object.freeze(items),url,parse});
})();

;
'use strict';

// A public class example has no connection to homework versions or check-ins.
// A missed example can be corrected in the learner's own mistake book.
window.WarmupView=(()=>{
  function title(q){
    return q===6?'Reading positive values':q===7?'Reading negative values':window.WeekOne.items[q].topic;
  }
  function misses(state){
    const rows=[];
    for(let n=0;n<32;n++){
      const value=state.warmupMisses?.[n];
      if(typeof value==='boolean')rows.push({q:Math.floor(n/4),variant:n%4,corrected:value});
    }
    return rows.sort((a,b)=>Number(a.corrected)-Number(b.corrected));
  }
  function record(state,q,variant,right,save){
    const n=4*q+variant;
    const previous=state.warmupMisses;
    if(right&&typeof previous?.[n]!=='boolean')return null;
    if(previous?.[n]===right)return true;
    state.warmupMisses={...previous,[n]:right};
    try{if(save())return true;}catch{}
    if(previous)state.warmupMisses=previous;
    else delete state.warmupMisses;
    return false;
  }
  // Feedback omits reserved questions. Only the original bank index can be
  // used in Mistakes. This optional check never moves a scheduled review.
  function recordSkill(state,q,index,right,code,save){
    const previous=state.skillMisses;
    const rows=previous?.[q];
    if(right&&!rows?.some(row=>row.index===index&&!row.corrected))return null;
    // remember replaces one array. Keep the old map intact for rollback.
    state.skillMisses={...previous};
    window.GuestRecall.remember(state,q,index,right,4,code);
    const changed=state.skillMisses[q]!==rows;
    try{if(changed&&save())return true;}catch{}
    if(previous)state.skillMisses=previous;
    else delete state.skillMisses;
    return changed?false:null;
  }

  function render(host,{q,variant,state,save,marks,terms,add,button,check,close,change,back,skill,preview,revision}){
    const items=skill?.items??window.Warmup.items[q];
    const item=items[variant];
    const choice=preview&&skill&&item.format==='choice';
    const networks=choice&&window.GuestNetworks;
    const originalIndex=preview?undefined:skill?.indices?.[variant];
    const mapped=Number.isSafeInteger(originalIndex)&&originalIndex>=0;
    const revising=!preview&&Number.isInteger(revision?.number)&&revision.number>0&&typeof revision.onEdit==='function';
    host.replaceChildren();
    if(choice)host.classList.add('choice-preview');
    const top=add(host,'div','warmup-head');
    add(top,'strong','',revising?'Practice · Q'+revision.number:skill?'Quick practice':'Class warm-up');
    button(top,'small-btn',back,close);
    const question=add(host,'article','question');
    if(choice&&q>=84)question.classList.add('program-question');
    const header=add(question,'div','question-kicker');
    // Some skill names contain the answer to an identification question.
    add(header,'span','eyebrow',choice?'Choose one answer · Ex. '+(variant+1)+' of '+items.length:
      (skill?.name??title(q))+' · Ex. '+(variant+1));
    if(!skill)marks.mount(header,{kind:'warmup',id:q,index:variant});
    const prompt=add(question,'h2');
    prompt.id='warmup-title';
    prompt.tabIndex=-1;
    terms(prompt,item.prompt);
    const form=add(question,'form');
    let input;
    if(choice){
      form.autocomplete='off';
      input=networks.choices(form,item,add).querySelector('input');
    }else{
      window.ExamLayout?.working(form,item);
      const field=add(form,'label','field');
      input=add(field,'input');
      input.name='answer';input.autocomplete='off';input.spellcheck=false;
      input.autocapitalize='off';input.placeholder='Your answer';input.maxLength=32;
      input.setAttribute('aria-label','Your answer');
      if(item.format==='binary')window.ExamLayout?.input(input,item.answer.length);
      if(item.unit)add(field,'span','',item.unit);
    }
    const error=add(form,'p','error');
    error.setAttribute('role','alert');
    const hint=add(form,'details');
    const tip=add(hint,'summary','','Hint');
    terms(add(hint,'p'),item.hint);
    let helped=false;
    const useHint=()=>{helped=true;tip.textContent='Hint used';};
    tip.onclick=()=>{if(!hint.open)useHint();};
    hint.ontoggle=()=>{if(hint.open)useHint();};
    const submit=add(form,'button','primary','Check answer');
    submit.type='submit';
    if(choice){
      submit.disabled=true;
      form.onchange=()=>{submit.disabled=!form.querySelector('input:checked');error.textContent='';};
    }
    const note=add(question,'p','warmup-note',mapped?'Missed questions go to Mistakes. Your homework stays unchanged.':
      skill?'Practice only · Your answer is not saved.':
      'Practice only · No score sent to your teacher.');
    form.onsubmit=e=>{
      e.preventDefault();
      if(!form.isConnected)return;
      let raw,right;
      try{raw=choice?networks.read(form,item):input.value;right=check(item,raw);}
      catch(err){error.textContent=err.message;input.focus();return;}
      if(hint.open)useHint();
      const coach=window.RepairCoach;
      const answer=!right&&(mapped||revising)?coach.normalise(item,raw):undefined;
      const code=mapped&&!right?coach.match(q,originalIndex,answer):undefined;
      const result=mapped?recordSkill(state,q,originalIndex,right,code,save):
        skill?null:record(state,q,variant,right,save);
      form.remove();note.remove();
      const feedback=add(question,'div','feedback '+(right?'yes':'no'));
      feedback.setAttribute('role','status');
      if(choice){
        networks.explain(feedback,item,raw,right,helped,{add,button,terms});
        // The options have gone away, so keep the answer on the board.
        if(right)feedback.querySelector('strong').append(' · '+raw);
      }else{
        if(answer!==undefined){
          coach.compare(feedback,item,answer,{add});
          const tip=code&&coach.exercise(q,originalIndex,code)?.tip;
          if(tip)add(feedback,'p','repair-tip',tip);
        }else {
          const value=add(feedback,'strong','',right?(helped?'Correct with a hint':'Correct'):'Answer · '+coach.display(item,item.answer));
          window.ExamLayout?.answer(value,item);
        }
        terms(add(feedback,'p'),item.explanation);
      }
      if(result!==null)add(feedback,'small','review-note',
        result?(right?'Corrected in Mistakes':'Saved to Mistakes'):'Practice only · Changes could not be saved.');
      if(revising){
        let other;
        for(let step=1;step<items.length;step++){
          const i=(variant+step)%items.length;
          if(items[i].prompt.trim()!==item.prompt.trim()){other=i;break;}
        }
        const edit=['warmup-edit','Edit Q'+revision.number,()=>revision.onEdit()];
        const retry=['warmup-more','Try another example',()=>change(other)];
        const actions=other===undefined?[edit]:right&&!helped?[edit,retry]:[retry,edit];
        for(const [i,[cls,label,act]] of actions.entries()){
          const action=button(question,(i?'exit ':'primary ')+cls,label,()=>{
            if(question.isConnected)act();
          });
          if(!i){
            action.focus({preventScroll:true});
            action.scrollIntoView({block:'nearest'});
          }
        }
        return;
      }
      const done=preview?null:button(question,'primary','Done',close);
      const more=button(question,preview?'primary':'exit','Try another example',()=>change((variant+1)%items.length));
      // Start at the explanation, before any optional quick check.
      if(choice)feedback.tabIndex=-1;
      const next=choice?feedback:done??more;
      next.focus({preventScroll:true});
      next.scrollIntoView({block:'nearest'});
    };
    prompt.focus({preventScroll:true});
    host.scrollTop=0;
  }
  return Object.freeze({render,title,misses});
})();

;
'use strict';

// Stable v1 case positions for bookmarks and reviews. The proposed solutions
// are authored examples. error is the first faulty step, counting from zero.
// A sound solution still needs a reason. Only the follow-up uses key.
window.BeatCases = (() => {
  const cases = [
    {
      topic:1, skill:'Two’s complement',
      prompt:'Represent −13 in 8-bit two’s complement.',
      steps:[
        'Write +13 as 00001101.',
        'Flip every bit to get 11110010.',
        'Stop here and store 11110010.'
      ],
      error:2, ask:'What should be stored after the bits are flipped?',
      options:['Subtract one to get 11110001.', 'Add one to get 11110011.', 'Keep the inverted bits 11110010.'],
      key:1,
      why:'Inverting alone gives one’s complement. Add 1 to get 11110011. Its signed value is −128 + 115 = −13.'
    },
    {
      topic:0, skill:'Binary to hex',
      prompt:'Write the byte 0000 1110 as exactly two hexadecimal digits.',
      steps:[
        'Split the byte into two groups of four bits.',
        'The groups have values 0 and 14.',
        'Use E for 14 and write 0E.'
      ],
      error:null, ask:'Why keep the zero in the answer?',
      options:['The zero tells us E is negative.', 'The zero moves E into the sixteens place.', 'The left four bits need their own digit.'],
      key:2,
      why:'Each group of four bits maps to one hex digit. The high group is 0, so the two-digit form is 0E.'
    },
    {
      topic:3, skill:'Colour depth',
      prompt:'A bitmap uses five distinct colours. Find the minimum fixed number of bits per pixel.',
      steps:[
        'Two bits allow four different codes.',
        'Give black and white the same code to fit five colours.',
        'Choose two bits per pixel.'
      ],
      error:1, ask:'Which change lets a decoder distinguish all five colours?',
      options:['Use 3 bits to give 8 possible codes.', 'Keep 2 bits and treat 00 as a fifth code.', 'Use 2 bits and reserve 11 for black.'],
      key:0,
      why:'The decoder needs a unique code for each colour. Two bits give only four codes. Three bits give eight, so the minimum is 3 bits per pixel.'
    },
    {
      topic:5, skill:'Run-length encoding',
      prompt:'Encode ABABAB as runs. Each original letter uses one byte. Each run stores a one-byte count and a one-byte letter.',
      steps:[
        'No two adjacent letters match, so there are six runs.',
        'The runs take 6 × 2 = 12 bytes.',
        'The encoded data is twice the original size.'
      ],
      error:null, ask:'Why does this encoding increase the size?',
      options:['Every one-letter run adds a count byte.', 'Each distinct letter needs a separate dictionary.', 'The decoder sorts the letters into two runs.'],
      key:0,
      why:'Runs group consecutive equal letters. Here each letter stands alone, so storing six counts alongside six letters takes 12 bytes instead of 6.'
    },
    {
      topic:4, skill:'Sound channels',
      prompt:'A 2-second clip has 2 channels. Each channel stores 8,000 samples per second at one byte per sample. How many data bytes are needed?',
      steps:[
        'Share the 8,000 samples per second equally between the two channels.',
        'Each channel then stores 4,000 × 2 = 8,000 samples.',
        'The clip takes 16,000 bytes.'
      ],
      error:0, ask:'How much space does the clip actually need?',
      options:['16,000 bytes across both channels.', '64,000 bytes across both channels.', '32,000 bytes across both channels.'],
      key:2,
      why:'Each channel gets the full sampling rate. Two channels × 8,000 samples per second × 2 seconds × 1 byte = 32,000 bytes.'
    },
    {
      topic:2, skill:'ASCII codes',
      prompt:'Uppercase A has denary ASCII code 65. Find the code for uppercase C.',
      steps:[
        'Uppercase letters have consecutive codes.',
        'Moving from A to C takes three increments.',
        'The code for C is 65 + 3 = 68.'
      ],
      error:1, ask:'How many increments take us from A to C?',
      options:['One increment gives 66.', 'Two increments give 67.', 'Three increments give 68.'],
      key:1,
      why:'Count the gaps. A to B is one increment, and B to C is another. C has code 67.'
    },
    {
      topic:3, skill:'Vector file size',
      prompt:'A vector file has a 6-byte header and three circles. Each stores x, y and radius at one byte each, plus a 3-byte fill. Find the file size.',
      steps:[
        'One circle takes 3 + 3 = 6 bytes.',
        'Three circles take 18 bytes.',
        'Add the header once for a total of 24 bytes.'
      ],
      error:null, ask:'If you add a fourth circle, what changes?',
      options:['Add 3 bytes for the coordinates and radius only.', 'Add 6 bytes for one complete circle.', 'Add 12 bytes for a circle and another header.'],
      key:1,
      why:'The 6-byte header belongs to the whole file. Three circles bring the total to 24 bytes. One more record takes it to 30 bytes.'
    },
    {
      topic:1, skill:'Signed overflow',
      prompt:'A 4-bit two’s complement adder adds 0111 and 0001. Does signed overflow occur?',
      steps:[
        'Adding the bits gives 1000.',
        'There is no carry out, so signed overflow is impossible.',
        'The stored word represents +8.'
      ],
      error:1, ask:'How should we interpret the result?',
      options:['Overflow occurred and 1000 represents −8.', 'There was no overflow and 1000 represents +8.', 'Overflow occurred and the adder stored +7.'],
      key:0,
      why:'Four-bit two’s complement ranges from −8 to +7. The sum +8 is outside that range. The stored word 1000 represents −8.'
    },
    {
      topic:2, skill:'UTF-8 storage',
      prompt:'A label stores A€ in UTF-8. A uses one byte and € uses three bytes. Count the data bytes only.',
      steps:[
        'Allow one byte for every character in the label.',
        'There are two characters.',
        'The label uses two bytes.'
      ],
      error:0, ask:'Which total uses the stated sizes?',
      options:['Two characters use 2 bytes.', 'Two characters use 6 bytes.', 'The two sizes add up to 4 bytes.'],
      key:2,
      why:'UTF-8 characters can take different numbers of bytes. A uses 1 and € uses 3, for 4 bytes in total.'
    },
    {
      topic:0, skill:'Reading BCD',
      prompt:'A display stores 0101 1001 in 8421 BCD. What denary number does it show?',
      steps:[
        'Read all eight bits as one unsigned binary number.',
        'The set bits have weights 64, 16, 8 and 1.',
        'The display shows 89.'
      ],
      error:0, ask:'What do the two groups mean in BCD?',
      options:['The digits are 5 then 9, giving 59.', 'The digits are 9 then 5, giving 95.', 'The digits add to 14, giving 14.'],
      key:0,
      why:'Restart the weights 8, 4, 2, 1 in each group. The first digit is 4 + 1 = 5. The next is 8 + 1 = 9. The display shows 59.'
    },
    {
      topic:5, skill:'Space saved',
      prompt:'A file shrinks from 80 bytes to 20 bytes. What percentage of the original size is saved?',
      steps:[
        'The file is 60 bytes smaller.',
        'The new file occupies 20 ÷ 80 × 100 = 25% of the original space.',
        'The saving is 25%.'
      ],
      error:2, ask:'Which calculation gives the percentage saved?',
      options:['20 ÷ 80 × 100 = 25%.', '60 ÷ 80 × 100 = 75%.', '60 ÷ 20 × 100 = 300%.'],
      key:1,
      why:'Use the reduction, 60 bytes, as a fraction of the original 80 bytes. The saving is 75% and 25% remains.'
    },
    {
      topic:4, skill:'Sample resolution',
      prompt:'A recorder stores 1 channel. It changes from 4 to 5 bits per sample. What happens to the number of possible amplitude levels?',
      steps:[
        'Four bits allow 16 levels.',
        'Five bits allow 32 levels.',
        'The number of possible levels doubles.'
      ],
      error:null, ask:'How does the extra bit create more levels?',
      options:['It adds one extra level to the whole range.', 'It doubles the number of samples per second.', 'It gives each old bit pattern two possible endings.'],
      key:2,
      why:'Each four-bit pattern can be extended with 0 or 1. That gives 2 × 16 = 32 levels. Sampling rate is a separate setting.'
    },
    {
      topic:3, skill:'Bitmap file size',
      prompt:'An uncompressed icon has 8 × 3 pixels, 2 bits per pixel and a 10-byte header. Find its size in bytes without padding.',
      steps:[
        'The icon contains 24 pixels.',
        'The pixels use 24 × 2 = 48 bits.',
        'Adding the header gives 48 + 10 = 58 bytes.'
      ],
      error:2, ask:'Which total puts both sizes in bytes?',
      options:['48 + 10 = 58 bytes.', '48 ÷ 8 = 6 bytes.', '48 ÷ 8 + 10 = 16 bytes.'],
      key:2,
      why:'Eight bits make one byte. The pixels take 6 bytes and the header takes another 10, so the file uses 16 bytes.'
    },
    {
      topic:5, skill:'Dictionary coding',
      prompt:'PLAN occurs three times. A single 5-byte dictionary entry stores PLAN and its code. Each occurrence uses a 1-byte code. Find the total size.',
      steps:[
        'Store a fresh dictionary entry for each occurrence.',
        'The dictionary takes 3 × 5 = 15 bytes.',
        'Add three code bytes for a total of 18 bytes.'
      ],
      error:0, ask:'How much storage does the scheme require?',
      options:['3 bytes for the codes alone.', '18 bytes for three entries and three codes.', '8 bytes for one entry and three codes.'],
      key:2,
      why:'All three occurrences refer to the same entry. Count the entry once and each code once, giving 5 + 3 = 8 bytes.'
    },
    {
      topic:4, skill:'Sampling rate',
      prompt:'A clip with 1 channel is recorded at 16 kHz instead of 8 kHz. Duration and bits per sample stay fixed. How does the raw audio data size change?',
      steps:[
        'The number of samples per second doubles.',
        'Each sample must now use twice as many bits.',
        'The audio data becomes four times as large.'
      ],
      error:1, ask:'Which prediction keeps the sample resolution fixed?',
      options:['Twice as many samples take twice the space.', 'Each sample takes half the space, so the total stays fixed.', 'Twice as many bits per sample make the total four times larger.'],
      key:0,
      why:'The sampling rate doubles while the size of each sample stays the same. The total audio data size doubles.'
    },
    {
      topic:2, skill:'Packing ASCII',
      prompt:'Pack ten 7-bit ASCII codes together and pad only at the end. How many whole bytes are needed?',
      steps:[
        'Ten codes take 70 bits.',
        'Eight full bytes hold 64 bits, leaving 6 bits to store.',
        'One more byte holds those 6 bits, giving 9 bytes.'
      ],
      error:null, ask:'How much padding is in the final byte?',
      options:['The final byte needs 6 padding bits.', 'The final byte needs 2 padding bits.', 'The final byte needs 1 padding bit.'],
      key:1,
      why:'Nine bytes hold 72 bits. The ten codes use 70 bits, leaving 2 padding bits in the last byte.'
    },
    {
      topic:0, skill:'Storage units',
      prompt:'How many more bytes does 2 KiB hold than 2 kB?',
      steps:[
        'One KiB holds 1,024 bytes and one kB holds 1,000 bytes.',
        'A single pair differs by 24 bytes.',
        'The difference for two units is also 24 bytes.'
      ],
      error:2, ask:'How do you scale the difference to two units?',
      options:['Double 24 to get 48 bytes.', 'Halve 24 to get 12 bytes.', 'Keep the difference at 24 bytes.'],
      key:0,
      why:'Two KiB hold 2,048 bytes and two kB hold 2,000 bytes. The difference is 2 × 24 = 48 bytes.'
    },
    {
      topic:1, skill:'One’s complement',
      prompt:'Represent −5 in 8-bit one’s complement.',
      steps:[
        'Write +5 as 00000101.',
        'Flip each bit to get 11111010.',
        'Store 11111010 without adding one.'
      ],
      error:null, ask:'Which check confirms this represents −5?',
      options:['The leading 1 followed by 0000101 encodes −5 here.', 'Flipping all eight bits back gives +5.', 'Adding one produces the original +5.'],
      key:1,
      why:'One’s complement uses the bitwise inverse of the positive word. Flipping 11111010 restores 00000101, which is +5.'
    }
  ];
  for (const item of cases) {
    Object.freeze(item.steps);
    Object.freeze(item.options);
    Object.freeze(item);
  }
  return Object.freeze(cases);
})();

;
'use strict';

// Original practice rubrics. Each point is worth one mark. A line index of
// zero means the first line earns credit. Only null denotes a missing point.
// Case positions are persistent references for bookmarks and corrections.
window.ExamCases = (() => {
  const point = (label,line,why) => Object.freeze({label,line,why});
  const cases = [
    {
      topic:4, skill:'Sampling rate',
      prompt:'A recorder doubles its sampling rate. Explain how this can capture a cymbal crash more accurately.',
      lines:[
        'It measures the sound twice as often.',
        'The recording takes up more space.'
      ],
      points:[
        point('More samples per second',0,'“Twice as often” gives the change in timing.'),
        point('Capture faster changes',null,'File size alone gives no reason for the change in accuracy.')
      ],
      ask:'Which sentence would earn the missing mark?',
      options:[
        'Each reading now has twice as many bits.',
        'Closer readings can capture quicker changes in the waveform.',
        'The extra samples make the cymbal louder.'
      ],
      key:1,
      why:'A shorter gap between samples helps capture rapid changes. Sample resolution can stay the same.'
    },
    {
      topic:0, skill:'BCD digits',
      prompt:'A scoreboard shows 25. Give the 8421 BCD pattern and explain how it is formed.',
      lines:[
        'Each decimal digit gets its own four bits.',
        'The pattern is 0010 0101.'
      ],
      points:[
        point('Encode digits separately',0,'The answer assigns a four-bit group to each digit.'),
        point('Give the correct pattern',1,'0010 represents 2 and 0101 represents 5, in that order.')
      ],
      ask:'Why would 0001 1001 lose the pattern mark?',
      options:[
        'A BCD pattern cannot start with a zero.',
        'The groups must be read from right to left.',
        'Those BCD groups represent the digits 1 and 9.'
      ],
      key:2,
      why:'0001 1001 is 25 in ordinary binary. In BCD the two groups display 19.'
    },
    {
      topic:1, skill:'Signed overflow',
      prompt:'A four-bit two’s complement adder adds 0111 and 0001. Does overflow occur? Justify your answer.',
      lines:[
        'There is no overflow.',
        'There is no carry out of the leftmost bit.'
      ],
      points:[
        point('Identify overflow',null,'The intended sum is +8, which will not fit.'),
        point('Justify using the signed range or sign',null,'A carry out alone cannot decide signed overflow.')
      ],
      ask:'Which fact gives a valid reason to change the verdict?',
      options:[
        'The largest positive value is +7.',
        'Four bits can store positive values up to +15 here.',
        'Every addition with a carry between two columns overflows.'
      ],
      key:0,
      why:'The sum exceeds +7. The stored bits 1000 represent −8 in this format.'
    },
    {
      topic:2, skill:'ASCII codes',
      prompt:'In ASCII, A is 65 and capital letters are consecutive. Show how to find the code for C in denary and as an eight-bit byte.',
      lines:[
        'C is two places after A, so I add 2.',
        'The denary code is 67.',
        'The byte is 0100 0010.'
      ],
      points:[
        point('Find the offset',0,'C is two positions after A.'),
        point('Give the denary code',1,'65 + 2 gives 67.'),
        point('Write the byte',null,'The byte shown has value 66. The first two marks stand.')
      ],
      ask:'Which byte would complete the answer?',
      options:['0100 0011','0100 0001','0100 0110'],
      key:0,
      why:'The 64, 2 and 1 positions give 67. Keep the leading zero for a full byte.'
    },
    {
      topic:3, skill:'Vector logos',
      prompt:'A logo contains one circle. Describe how a vector file stores it, give a property and explain why it scales cleanly.',
      lines:[
        'The drawing list contains a circle object.',
        'The designer could edit it later.',
        'The software redraws the circle at each new size.'
      ],
      points:[
        point('Identify a drawing object',0,'The circle is an object in the drawing list.'),
        point('Name a circle property',null,'Being able to edit an object does not name a stored property.'),
        point('Explain how the edge stays smooth',2,'The software redraws the shape at the required scale.')
      ],
      ask:'Which addition names a property of the circle itself?',
      options:[
        'The drawing list contains one object.',
        'The monitor is 1,920 pixels wide.',
        'The circle has a radius of 8 mm.'
      ],
      key:2,
      why:'The radius defines the size of this object. The other details describe the list or the display.'
    },
    {
      topic:5, skill:'Run-length encoding',
      prompt:'Encode AABAA as run-length pairs in (count, symbol) order. Explain how you decided where a run ends.',
      lines:[
        'The pairs are (4, A) (1, B).',
        'I combined every occurrence of the same letter.'
      ],
      points:[
        point('Encode the single B',0,'The pair (1, B) earns credit even though the full sequence is wrong.'),
        point('Keep both A runs in order',null,'The B splits the A symbols into two runs.'),
        point('State the boundary rule',null,'Matching symbols must be consecutive to form one run.')
      ],
      ask:'Which edit fixes the pairs?',
      options:[
        '(2, A) (1, B) (2, A)',
        '(1, B) (2, A) (2, A)',
        '(2, A) (2, A) (1, B)'
      ],
      key:0,
      why:'A change of symbol ends a run. The next A after B starts a fresh count.'
    },
    {
      topic:2, skill:'Multilingual text',
      prompt:'A sign must show both English and Chinese. Explain why the designer chooses Unicode over standard ASCII.',
      lines:[
        'Standard ASCII has no codes for Chinese characters.',
        'Unicode includes both scripts in one character set.'
      ],
      points:[
        point('Identify the ASCII limitation',0,'The answer names characters the sign needs but ASCII lacks.'),
        point('Relate Unicode coverage to the sign',1,'The same character set can represent both languages.')
      ],
      ask:'Which extra fact correctly supports the first point?',
      options:[
        'ASCII stores only digits and punctuation.',
        'Standard ASCII uses seven bits, giving 128 codes.',
        'Every ASCII code is reserved for a letter.'
      ],
      key:1,
      why:'Seven bits give 128 patterns. Standard ASCII covers Latin letters, digits and other symbols, with no Chinese characters.'
    },
    {
      topic:1, skill:'One’s complement',
      prompt:'Show the positive pattern, the inversion and the final four-bit one’s complement representation of −3.',
      lines:[
        'I write +3 as 0011.',
        'I invert all four bits to get 1100.',
        'I add one and submit 1101.'
      ],
      points:[
        point('Represent +3 in four bits',0,'0011 has value 3.'),
        point('Invert every bit',1,'All four bits are correctly inverted.'),
        point('Give the final one’s complement word',null,'The stated final answer includes an extra addition.')
      ],
      ask:'Which final instruction would earn the last mark?',
      options:[
        'Stop after the inversion and submit 1100.',
        'Keep the magnitude and set the sign bit to give 1011.',
        'Add one to the positive word before inverting it.'
      ],
      key:0,
      why:'One’s complement ends at inversion. Adding one after inversion gives the two’s complement form.'
    },
    {
      topic:4, skill:'Sampling resolution',
      prompt:'A recorder changes from 8 to 16 bits per sample at the same rate. State the new number of amplitude levels and explain the effect on rounding.',
      lines:[
        'It now has 16 possible levels.',
        'It takes readings more often, so rounding improves.'
      ],
      points:[
        point('Give the number of levels',null,'16 is the bit count. Each different pattern represents a level.'),
        point('Explain the smaller rounding error',null,'The rate is unchanged. The answer needs a link to the spacing of levels.')
      ],
      ask:'Which sentence would earn the rounding mark?',
      options:[
        'A louder signal makes each sample shorter.',
        'The time between readings is halved.',
        'Closer levels over the same range reduce the maximum rounding error.'
      ],
      key:2,
      why:'Sixteen bits allow 65,536 levels. With evenly spaced levels across the same range, the closest level can be a better fit.'
    },
    {
      topic:5, skill:'Lossless compression',
      prompt:'A studio sends a compressed copy of a program. Choose a compression type, describe recovery and explain why it matters.',
      lines:[
        'Use lossless compression.',
        'Decompression restores every original bit.',
        'Changing even one instruction could alter what the program does.'
      ],
      points:[
        point('Choose lossless compression',0,'The method is clearly named.'),
        point('Describe exact recovery',1,'Every original bit can be reconstructed.'),
        point('Explain the program risk',2,'The answer connects a changed instruction to changed behaviour.')
      ],
      ask:'Which argument best supports the method for a second file, a table of exam scores?',
      options:[
        'Changing a single digit could change a result.',
        'A smaller file is always easier to read.',
        'All files get smaller with lossless compression.'
      ],
      key:0,
      why:'The values must survive exactly. The reason depends on the purpose of the file.'
    },
    {
      topic:0, skill:'Hexadecimal notation',
      prompt:'Give two reasons a technician might write a long binary pattern in hexadecimal when checking it by hand.',
      lines:[
        'Displaying the pattern in hex halves the RAM occupied by the original data.',
        'The technician has fewer digits to copy.'
      ],
      points:[
        point('Give a benefit for the reader',1,'A shorter written pattern means fewer digits to copy.'),
        point('Give a second valid reason',null,'Changing the notation leaves the underlying bits unchanged.')
      ],
      ask:'Which sentence adds a distinct benefit?',
      options:[
        'Hexadecimal removes any errors already in the data.',
        'Each hex digit maps directly to a group of four bits.',
        'The same processor runs the pattern faster in hex.'
      ],
      key:1,
      why:'The technician can check a single group against its hex digit without converting the whole number.'
    },
    {
      topic:3, skill:'Colour depth',
      prompt:'A badge uses five colours. Find the minimum fixed bits per pixel. Show how many codes that gives and why one fewer bit fails.',
      lines:[
        'Two bits give only four codes.',
        'I need three bits per pixel.',
        'Three bits give six codes.'
      ],
      points:[
        point('Reject two bits',0,'Four codes cannot distinguish five colours.'),
        point('Choose three bits per pixel',1,'Three is the smallest bit count that works.'),
        point('Give the three-bit capacity',null,'Each extra bit doubles the number of patterns.')
      ],
      ask:'Which calculation completes the justification?',
      options:['3 × 2 = 6 codes','3 × 3 = 9 codes','2 × 2 × 2 = 8 codes'],
      key:2,
      why:'Each of the three positions can be 0 or 1. There are eight combinations, so three codes remain unused.'
    },
    {
      topic:1, skill:'Signed place values',
      prompt:'Read 1011 as a four-bit two’s complement number. Show the sign bit’s weight, the contribution of the other bits and the final value.',
      lines:[
        'The leftmost 1 contributes −8.',
        'The two rightmost ones add 2 + 1 = 3.',
        'The value is −5.'
      ],
      points:[
        point('Use the negative weight',0,'The leftmost bit in this four-bit format has weight −8.'),
        point('Read the other positions',1,'The 4 position is zero. The remaining ones add 3.'),
        point('Combine the contributions',2,'−8 + 3 equals −5.')
      ],
      ask:'Why would the same bits mean 11 in unsigned binary?',
      options:[
        'The rightmost bit becomes the sign bit.',
        'The leftmost weight changes from −8 to +8.',
        'Each of the four bits is inverted.'
      ],
      key:1,
      why:'Only the interpretation changes. The unsigned weights give 8 + 2 + 1.'
    },
    {
      topic:2, skill:'Extended ASCII',
      prompt:'How many codes are available in seven-bit ASCII and in an eight-bit extension? Explain the effect of the extra bit.',
      lines:[
        'The two sets have 7 and 8 codes.',
        'One more bit adds one more code.'
      ],
      points:[
        point('Give the ASCII capacity',null,'Seven bits give 2⁷ distinct patterns.'),
        point('Give the extended capacity',null,'Eight is the bit count. The number of patterns is 2⁸.'),
        point('Explain why the capacity doubles',null,'A new bit gives two versions of every existing pattern.')
      ],
      ask:'Which statement explains the extra capacity?',
      options:[
        'All the existing codes are shifted up by one.',
        'The new bit can be 0 or 1 for each seven-bit pattern.',
        'Every pair of old codes is merged into one.'
      ],
      key:1,
      why:'There are 128 seven-bit patterns and 256 eight-bit patterns. The extra position doubles the possibilities.'
    },
    {
      topic:5, skill:'Dictionary compression',
      prompt:'A map repeats the word “station” many times. Describe dictionary compression and give one cost that can limit the saving.',
      lines:[
        'Store “station” once in a dictionary.',
        'Replace each occurrence with a shorter code.',
        'The result must always be smaller.'
      ],
      points:[
        point('Store the repeated word once',0,'The dictionary keeps the original word.'),
        point('Refer to the stored word',1,'The shorter code takes the place of each occurrence.'),
        point('Identify an overhead',null,'The answer assumes a saving without allowing for the dictionary.')
      ],
      ask:'Which addition explains why a short map file might grow?',
      options:[
        'A shorter code always needs more space than the word.',
        'Every word must be stored twice after compression.',
        'The dictionary itself could take more bytes than the codes save.'
      ],
      key:2,
      why:'The file must carry the dictionary if the reader lacks a copy. Repeated codes need to save enough space to cover that cost.'
    },
    {
      topic:0, skill:'Storage units',
      prompt:'Two files are labelled 1 KiB and 1 kB. Which is larger and by how many bytes?',
      lines:[
        'Both files contain the same number of bytes.',
        'The difference is zero.'
      ],
      points:[
        point('Choose the larger file',null,'The prefixes represent different multipliers.'),
        point('Find the difference in bytes',null,'The difference is greater than zero.')
      ],
      ask:'Which calculation shows how many more bytes 1 KiB holds than 1 kB?',
      options:['1,024 ÷ 8 = 128','1,024 − 1,000 = 24','1,000 − 1,024 = −24'],
      key:1,
      why:'1 KiB contains 1,024 bytes. That is 24 bytes more than 1 kB.'
    },
    {
      topic:4, skill:'Audio file size',
      prompt:'A one-second mono clip uses 8 samples per second, 16 bits each. Find the sample count and raw size in bits and bytes.',
      lines:[
        'There are eight samples.',
        'The samples need 8 × 16 = 128 bits.',
        'That gives 128 bytes.'
      ],
      points:[
        point('Count the samples',0,'One second at eight samples per second gives eight samples.'),
        point('Compute the bit count',1,'The answer multiplies the sample count by the bits per sample.'),
        point('Convert bits to bytes',null,'The final line changes the unit without changing the number.')
      ],
      ask:'Which operation converts the 128 bits to bytes?',
      options:['Divide by 16 to get 8 bytes.','Multiply by 8 to get 1,024 bytes.','Divide by 8 to get 16 bytes.'],
      key:2,
      why:'A byte contains eight bits. Sixteen bits is the size of one sample here, so each sample occupies two bytes.'
    },
    {
      topic:3, skill:'Bitmap dimensions',
      prompt:'A bitmap doubles both pixel dimensions at fixed colour depth. Explain the changes to pixel count and raw pixel data size.',
      lines:[
        'Doubling rows and columns gives four times as many pixels.',
        'Each uses the same bits as before, so storage also quadruples.'
      ],
      points:[
        point('Explain the pixel count',0,'Both dimensions double, giving a factor of 2 × 2.'),
        point('Link pixel count to storage',1,'With fixed bits per pixel, storage grows by the same factor.')
      ],
      ask:'Which change alone would double the original pixel data size?',
      options:[
        'Double only the number of rows.',
        'Double the width and halve the height.',
        'Double the width and the height.'
      ],
      key:0,
      why:'Doubling just the row count doubles the number of pixels. The number of bits for each pixel stays fixed.'
    }
  ];
  for (const entry of cases) {
    for (const field of ['lines','points','options']) Object.freeze(entry[field]);
    Object.freeze(entry);
  }
  return Object.freeze(cases);
})();

;
'use strict';

// Case numbers refer to the public, ordered Chapter 1 scenarios. Store only
// the original and latest two-decision results, never the student's choices.
window.ReasoningLog = (() => {
  const modes = ['beat','exam'];
  const size = 18;
  const map = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const own = (obj,key) => map(obj) && Object.hasOwn(obj,key) ? obj[key] : undefined;
  const int = (value,limit) => Number.isSafeInteger(value) && value >= 0 && value < limit;

  function rows(state,mode) {
    if (!modes.includes(mode)) return [];
    const source = own(own(state,'reasoning'),mode);
    const result = [];
    if (!map(source)) return result;
    for (let id=0; id<size; id++) {
      const entry = own(source,id);
      if (!map(entry)) continue;
      const day = own(entry,'day'), first = own(entry,'first'), score = own(entry,'score');
      const missed = own(entry,'missed');
      if (!int(day,3000000) || !int(first,3) || !int(score,3) || typeof missed!=='boolean') continue;
      result.push({id,day,first,score,missed:missed || first<2 || score<2});
    }
    return result;
  }

  function copy(state) {
    let clean;
    for (const mode of modes) {
      for (const {id,...entry} of rows(state,mode)) {
        clean ??= {};
        (clean[mode] ??= {})[id] = entry;
      }
    }
    return clean;
  }

  function record(state,mode,id,day,firstCorrect,secondCorrect) {
    if (!map(state) || !modes.includes(mode) || !int(id,size) || !int(day,3000000) ||
        typeof firstCorrect!=='boolean' || typeof secondCorrect!=='boolean') return false;
    // Keep the entire previous reference available for rollback if saving fails.
    const clean = copy(state) ?? {};
    const cases = clean[mode] ??= {};
    const prior = cases[id];
    if (prior && day<prior.day) return false;
    const score = Number(firstCorrect) + Number(secondCorrect);
    cases[id] = {day,first:prior?.first ?? score,score,missed:score<2 || prior?.missed===true};
    state.reasoning = clean;
    return true;
  }

  return Object.freeze({record,rows,copy});
})();

;
'use strict';

// Every ID identifies a fixed authored example. No student work is used to
// generate questions. Dates come from the same Shanghai calendar as Today.
window.CasePractice=(()=>{
  const modes=['beat','exam'];
  const names={beat:'Beat the AI',exam:'Be the Examiner'};
  const cases=mode=>mode==='beat'?window.BeatCases:mode==='exam'?window.ExamCases:[];
  const key=(mode,id)=>mode[0]+id;
  const get=(mode,id)=>Number.isInteger(id)?cases(mode)[id]:undefined;
  const size=mode=>cases(mode).length;
  const history=(state,mode)=>window.ReasoningLog.rows(state,mode);
  const solved=(state,mode)=>history(state,mode).filter(row=>row.score===2).length;
  const answer=(mode,item)=>mode==='beat'?item.error??item.steps.length:
    item.points.filter(p=>p.line!==null).length;
  const limit=(mode,item)=>mode==='beat'?item.steps.length:item.points.length;
  function pending(state,mode,id){
    const value=state.reasoningPending?.[key(mode,id)];
    const item=get(mode,id);
    if(item&&Number.isInteger(value)&&value>=0&&value<=limit(mode,item))return value;
  }
  function next(state,mode,today,except){
    const rows=history(state,mode);
    const remaining=cases(mode).map((_,i)=>i).filter(i=>i!==except);
    const resume=remaining.find(i=>pending(state,mode,i)!==undefined);
    if(resume!==undefined)return resume;
    const queued=rows.filter(r=>r.id!==except&&r.score<2)
      .sort((a,b)=>a.day-b.day||a.id-b.id);
    if(queued[0]?.day<today)return queued[0].id;
    // A miss stays available immediately in Mistakes. Give the learner a
    // different situation before asking them to revisit it in the rotation.
    const fresh=remaining.filter(i=>!rows.some(r=>r.id===i));
    if(fresh.length){
      const previous=get(mode,except);
      return fresh.find(i=>get(mode,i).topic!==previous?.topic)??fresh[0];
    }
    return queued[0]?.id??null;
  }
  function misses(state){
    return modes.flatMap(mode=>history(state,mode).filter(r=>r.missed)
      .map(r=>({...r,mode,corrected:r.score===2})))
      .sort((a,b)=>a.corrected-b.corrected||b.day-a.day||a.id-b.id);
  }
  function hash(mode,id){
    return get(mode,id)?(mode==='beat'?'#beat-the-ai/':'#examiner/')+(id+1):null;
  }
  function parse(value){
    const match=/^#(beat-the-ai|examiner)(?:\/([1-9]|1[0-8]))?$/.exec(value);
    if(!match||match[0]!==value)return null;
    return {mode:match[1]==='beat-the-ai'?'beat':'exam',id:match[2]?Number(match[2])-1:undefined};
  }
  function update(state,mode,id,first,second,today,save){
    const item=get(mode,id);
    if(!item||!Number.isInteger(first)||first<0||first>limit(mode,item))return false;
    const prior=state.reasoning,unfinished=state.reasoningPending;
    const done=second!==undefined;
    const locked=pending(state,mode,id);
    if(done){
      if(locked!==first||!Number.isInteger(second)||!item.options[second])return false;
      if(!window.ReasoningLog.record(state,mode,id,today,first===answer(mode,item),second===item.key))return false;
    }else if(locked!==undefined)return false;
    const work={...unfinished};
    if(done)delete work[key(mode,id)];
    else work[key(mode,id)]=first;
    if(Object.keys(work).length)state.reasoningPending=work;
    else delete state.reasoningPending;
    try{if(save())return true;}catch{}
    if(prior===undefined)delete state.reasoning;else state.reasoning=prior;
    if(unfinished===undefined)delete state.reasoningPending;else state.reasoningPending=unfinished;
    return false;
  }
  function add(host,tag,cls,text){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!==undefined)node.textContent=text;
    host.append(node);
    return node;
  }
  function button(host,cls,text,action){
    const b=add(host,'button',cls,text);
    b.type='button';b.onclick=action;return b;
  }

  // The two activity tiles share a 72 by 60 illustration grid.
  function picture(host,mode){
    const ns='http://www.w3.org/2000/svg';
    const el=(p,tag,attrs)=>{
      const node=document.createElementNS(ns,tag);
      for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
      p.append(node);return node;
    };
    const svg=el(host,'svg',{viewBox:'0 0 72 60','aria-hidden':'true',class:'case-art'});
    const path=(d,fill)=>el(svg,'path',{d,fill});
    const rect=(x,y,width,height,rx,fill)=>el(svg,'rect',{x,y,width,height,rx,fill});
    const dot=(cx,cy,r,fill)=>el(svg,'circle',{cx,cy,r,fill});
    const ink='#124740';
    el(svg,'ellipse',{cx:36,cy:55,rx:27,ry:3.3,fill:'#173a3619'});
    if(mode==='beat'){
      rect(28,8,4,11,2,ink);dot(30,7,5,ink);dot(30,7,3,'#ffbf52');
      rect(2,24,9,14,4,'#efa73f');rect(51,24,9,14,4,'#efa73f');
      rect(7,15,48,32,13,ink);rect(12,19,38,23,10,'#11675e');
      rect(19,25,4,9,2,'#fff5cc');rect(36,25,4,9,2,'#fff5cc');
      path('M26 34Q30 39 34 34Q30 44 26 34','#fff5cc');
      path('M54 41L68 51Q72 58 64 57L50 45Z',ink);
      dot(49,35,14,'#e48823');dot(49,34,14,'#ffc549');dot(49,34,10,'#f8fff9');
      path('M47 27H51L50 35H48Z',ink);dot(49,38,1.8,ink);
    }else{
      rect(9,12,42,42,7,'#daa662');rect(9,9,42,42,7,'#f0bc68');
      rect(14,13,32,33,3,'#fffefa');rect(21,6,18,9,4,ink);dot(30,7,4,ink);dot(30,7,1.7,'#fff2d1');
      for(const y of [21,28,35])rect(19,y,18,3,1.5,'#bcd7ce');
      path('M51 13L61 19 44 43 33 48 34 37Z','#158575');
      path('M51 13L55 7Q58 4 61 6L66 10Q69 13 66 16L61 21Z','#ef845c');
      path('M50 15L53 11 63 18 60 22Z',ink);
      path('M34 37L44 43 33 48Z','#ffe0b5');path('M33 43L38 46 33 48Z',ink);
      dot(56,42,11,ink);dot(56,41,10,'#38a97b');
      path('M49.5 41L52 38.5 55 42 60 36.5 62.5 39 55 46Z','white');
    }
  }
  function options(host,state,today,launch){
    const group=add(host,'section','case-tiles');
    group.setAttribute('aria-label','Practice activities');
    for(const mode of modes){
      const id=next(state,mode,today);
      const count=solved(state,mode);
      const resume=id!==null&&pending(state,mode,id)!==undefined;
      const action=button(group,'case-tile '+mode,'',()=>launch(mode,id??0));
      action.dataset.case=mode;
      picture(action,mode);
      const text=add(action,'span','case-tile-text');
      add(text,'strong','',names[mode]);
      const label=resume?'Continue case '+(id+1):count?count+' / '+size(mode)+' solved':
        mode==='beat'?'Spot a mistake':'Mark an answer';
      add(text,'small','',label);
    }
    return group;
  }
  function describe(ref){
    const item=get(ref.kind,ref.id);
    return {ref,kind:ref.kind,type:names[ref.kind],topic:item.skill,prompt:item.prompt,action:'Open case'};
  }
  function mistakes(host,rows,launch){
    if(!rows.length)return;
    const group=add(host,'details','book-group case-misses');
    const count=rows.filter(row=>!row.corrected).length;
    group.open=!!count;
    add(group,'summary','',count?'Reasoning · '+count+' to retry':'Reasoning · All corrected');
    for(const {mode,id,corrected,score} of rows){
      const row=add(group,'article','mistake');
      const line=add(row,'div','book-line'),copy=add(line,'div');
      add(copy,'strong','',get(mode,id).skill);
      add(copy,'span','book-date',names[mode]+' · '+(corrected?'Corrected':score+' / 2'));
      const b=button(line,'small-btn',corrected?'Revisit':'Retry',()=>launch(mode,id));
      b.dataset.retryCase=key(mode,id);
    }
  }

  function notation(host,text){
    // Keep bit patterns legible and selectable without changing the text.
    for(const piece of text.split(/(\b[01]{4,16}\b)/g)){
      if(/^[01]{4,16}$/.test(piece))add(host,'span','case-word',piece);
      else if(piece)host.append(piece);
    }
  }
  function lines(host,item,beat,marked=false){
    const box=add(host,'div','case-sample');
    add(box,'strong','case-small',beat?'Simulated AI answer':'Sample answer');
    (beat?item.steps:item.lines).forEach((line,i)=>{
      const row=add(box,'div','case-line');
      if(marked){
        if(beat&&i===item.error)row.classList.add('is-flaw');
        if(!beat&&item.points.some(p=>p.line===i))row.classList.add('is-credit');
      }
      const num=add(row,'span','case-num',i+1);
      num.setAttribute('aria-label',(beat?'Step ':'Line ')+(i+1));
      notation(add(row,'span','case-line-text'),line);
    });
  }
  function label(mode,item,choice){
    if(mode==='beat')return choice===item.steps.length?'All steps correct':'Step '+(choice+1);
    return choice+' / '+item.points.length;
  }
  function response(host,mode,item,choice){
    const correct=answer(mode,item),yes=correct===choice;
    const bar=add(host,'div','case-verdict '+(choice===undefined?'':yes?'pass':'miss'));
    const line=mode==='exam'?'Practice mark · '+label(mode,item,correct):
      item.error===null?'All steps are correct':'First error · Step '+(correct+1);
    add(bar,'strong','',line);
    if(choice!==undefined)add(bar,'span','',yes?'You got it':'You chose '+label(mode,item,choice));
  }

  // Describe what to look for without revealing the allocation or the key.
  const criteria=[
    ['What changes in the timing of measurements?', 'How does this affect the waveform captured?'],
    ['Describe how BCD represents this value.', 'Give its complete bit pattern.'],
    ['Decide whether the result fits.', 'Justify using the range or the sign.'],
    ['Show the change from A to C.', 'Give the denary code.', 'Give the eight-bit representation.'],
    ['Describe the representation.', 'Give a property of the circle.', 'Account for a smooth edge after scaling.'],
    ['Encode the B run correctly.', 'Encode the A runs in order.', 'Explain the boundary between runs.'],
    ['Consider the character set of ASCII.', 'Relate Unicode to both languages.'],
    ['Give the positive pattern.', 'Show the inversion.', 'Give the final signed word.'],
    ['Give the exact number of amplitude levels.', 'Relate the spacing of levels to rounding.'],
    ['Choose a suitable method.', 'Explain what is recovered.', 'Connect this to the program.'],
    ['Give one benefit when checking by hand.', 'Give another distinct benefit.'],
    ['Rule out a shorter code.', 'Give the minimum width.', 'State its exact capacity.'],
    ['Give the leading bit’s contribution.', 'Give the contribution of the remaining bits.', 'Calculate the total.'],
    ['State the seven-bit capacity.', 'State the eight-bit capacity.', 'Explain how an extra bit changes the count.'],
    ['Explain how the word is stored.', 'Explain how repeats are represented.', 'Account for one cost.'],
    ['Choose the larger file.', 'Give the difference in bytes.'],
    ['Count the samples.', 'Calculate the size in bits.', 'Convert to bytes.'],
    ['Explain how the dimensions affect pixel count.', 'Relate this to storage at the same colour depth.'],
  ];
  function choose(host,{question,choices,kind,cta,submit}){
    const form=add(host,'form','case-form');
    const group=add(form,'fieldset','case-choices '+kind);
    add(group,'legend','',question==='Choose one answer'?'Tick (✓) one box.':question);
    const list=add(group,'div','case-options');
    let selected;
    choices.forEach((text,index)=>{
      const opt=add(list,'label','case-option');
      const radio=add(opt,'input','');
      radio.type='radio';radio.name='decision';radio.value=String(index);
      radio.required=true;
      radio.onchange=()=>{
        if(!radio.checked)return;
        selected=index;
        confirm.disabled=false;
      };
      const mark=kind==='steps'?(index===3?'':index+1):kind==='marks'?index:'ABC'[index];
      const token=kind==='reasons'?add(opt,'span','case-token exam-tick'):add(opt,'span','case-token',mark);
      token.setAttribute('aria-hidden','true');
      if(kind==='steps'&&index===3){
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
        const path=document.createElementNS(svg.namespaceURI,'path');
        svg.setAttribute('viewBox','0 0 24 24');
        path.setAttribute('d','M4 12L9.5 17.5 20 6.5');
        svg.append(path);token.append(svg);
      }
      const copy=add(opt,'span','case-choice-text');
      if(kind==='steps'&&index!==3)add(copy,'span','case-read','Step '+(index+1)+'. ');
      notation(copy,text);
    });
    const message=add(form,'p','error case-error');
    message.setAttribute('role','alert');
    const confirm=add(form,'button','primary',cta);
    confirm.disabled=true;
    confirm.type='submit';
    form.onsubmit=event=>{
      event.preventDefault();
      if(!form.isConnected||confirm.disabled||selected===undefined)return;
      confirm.disabled=true;
      if(!submit(selected)){
        message.textContent='Could not save this decision. Your choice is still here. Check your profile and try again.';
        confirm.disabled=false;
      }
    };
  }

  function result(host,{state,mode,id,first,second,exit,launch,day,source,persistent}){
    const item=get(mode,id);
    const rows=history(state,mode);
    const entry=rows.find(r=>r.id===id);
    const perfect=entry.score===2;
    const count=solved(state,mode);
    const headline=perfect?(count===size(mode)?'All 18 cases solved!':
      entry.missed?'Case corrected':mode==='beat'?'Case solved':'Marks well judged'):'Review the reasoning';
    const top=add(host,'div','case-result '+(perfect?'perfect':''));
    picture(top,mode);
    const title=add(top,'div','');
    add(title,'h2','',headline);
    add(title,'span','',entry.score+' / 2 decisions right'+
      (entry.first!==entry.score?' · First try '+entry.first+' / 2':''));
    if(!persistent)add(host,'small','case-stats','Practice only · Changes will not be saved.');
    response(host,mode,item,first);
    if(mode==='exam'){
      const guide=add(host,'div','case-rubric');
      for(const p of item.points){
        const earned=p.line!==null;
        const row=add(guide,'div','case-point');
        add(row,'span',earned?'earned':'missing',earned?'+1':'0');
        const copy=add(row,'div','');
        add(copy,'strong','',(earned?'Line '+(p.line+1)+' · ':'Missing · ')+p.label);
        add(copy,'p','',p.why);
      }
    }else{
      const line=item.error===null?'The method is sound.':item.steps[item.error];
      if(item.error!==null)notation(add(host,'p','case-fault'),line);
    }
    const solution=add(host,'section','case-solution');
    add(solution,'strong','',second===item.key?'Your reasoning was right':'Best explanation');
    if(second!==undefined&&second!==item.key){
      const other=add(solution,'p','case-incorrect');
      other.append('You chose “');notation(other,item.options[second]);other.append('”');
    }
    notation(add(solution,'p','case-best'),item.options[item.key]);
    notation(add(solution,'p',''),item.why);
    const details=add(host,'details','case-revisit');
    add(details,'summary','','See the original question');
    const prompt=add(details,'p','',item.prompt);
    window.ExamLayout?.preview(prompt);
    lines(details,item,mode==='beat',true);
    const note=!persistent?'':(perfect?count+' / '+size(mode)+' cases solved':'Saved in Mistakes · Retry when ready');
    if(note)add(host,'p','case-stats',note);
    const following=next(state,mode,day(),id);
    if(following!==null&&source==='skills'){
      const resume=pending(state,mode,following)!==undefined;
      const retry=rows.some(r=>r.id===following&&r.score<2);
      button(host,'primary',resume?'Continue case':retry?'Retry a missed case':'Next case',()=>launch(mode,following));
    }else if(count===size(mode)&&source==='skills'){
      button(host,'primary','Review next case',()=>launch(mode,(id+1)%size(mode)));
    }else{
      button(host,'primary',source==='today'?'Back to today':source==='mistakes'?'Back to Mistakes':source==='saved'?'Back to Saved':'Back to practice',exit);
    }
  }

  function render(host,options){
    const {state,mode,id,source,exit,marks,terms,day,save}=options;
    const item=get(mode,id),beat=mode==='beat';
    const panel=add(host,'section','lesson case-panel '+mode);
    const top=add(panel,'div','case-bar');
    const back=source==='today'?'Today':source==='mistakes'?'Mistakes':source==='saved'?'Saved':'Practice';
    button(top,'exit','‹ '+back,exit);
    add(top,'strong','',names[mode]);
    marks.mount(top,{kind:mode,id},{compact:true,label:item.skill});
    const progress=add(panel,'div','case-progress');
    progress.setAttribute('role','progressbar');
    progress.setAttribute('aria-label','Decisions made');
    progress.setAttribute('aria-valuemin','0');
    progress.setAttribute('aria-valuemax','2');
    add(progress,'i','');add(progress,'i','');
    const stage=add(panel,'div','case-stage');
    function draw(first,second,review=false){
      stage.replaceChildren();
      const follow=first!==undefined,done=review||second!==undefined;
      const step=done?2:follow?1:0;
      progress.setAttribute('aria-valuenow',String(step));
      [...progress.children].forEach((node,i)=>node.classList.toggle('lit',step>i));
      if(done){
        options.showResult();
        result(stage,{...options,first,second});
      }else{
        const meta=add(stage,'div','case-meta');
        add(meta,'span','eyebrow',item.skill);
        add(meta,'span','','Case '+(id+1)+' / '+size(mode));
        const prompt=add(stage,'h2','case-prompt');
        terms(prompt,item.prompt);
        if(!beat||follow)lines(stage,item,beat,follow);
        if(!beat&&!follow){
          const tips=add(stage,'details','case-guide');
          add(tips,'summary','','Marking criteria · '+item.points.length+' marks');
          const list=add(tips,'ul','');
          for(const point of criteria[id])add(list,'li','',point);
        }
        if(follow)response(stage,mode,item,first);
        const question=follow?item.ask:beat?'Where is the first mistake?':'How many marks would you award?';
        const choices=follow?item.options:beat?[...item.steps,'All steps are correct']:
          Array.from({length:item.points.length+1},(_,i)=>i+(i===1?' mark':' marks'));
        const cta=follow?'Check reasoning':beat?'Check answer':'Check my mark';
        choose(stage,{question,choices,kind:follow?'reasons':beat?'steps':'marks',cta,submit:value=>{
          const a=follow?first:value,b=follow?value:undefined;
          if(!update(state,mode,id,a,b,day(),save))return false;
          draw(a,b);
          return true;
        }});
        if(!follow)add(stage,'p','case-stats',beat?'Simulated AI solution · It could be correct.':
          'Original example · Practice marking guide');
      }
      const focus=stage.querySelector('h2');
      focus.tabIndex=-1;
      focus.focus({preventScroll:true});
      if(window.scrollY>panel.offsetTop)panel.scrollIntoView({block:'start',behavior:'instant'});
    }
    const locked=pending(state,mode,id);
    const review=options.restore&&locked===undefined&&history(state,mode).some(row=>row.id===id);
    draw(locked,undefined,review);
  }
  return Object.freeze({names,get,hash,parse,answer,next,update,misses,mistakes,describe,options,render,criteria,choose});
})();

;
'use strict';

// The four public labs use stable numeric IDs. A prediction is only needed
// until the learner finishes the check. Only the check can count as a miss.
window.LabLog = (() => {
  const size = 4;
  const map = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const own = (obj,key) => map(obj) && Object.hasOwn(obj,key) ? obj[key] : undefined;
  const int = (value,limit) => Number.isSafeInteger(value) && value >= 0 && value < limit;
  const bool = value => typeof value === 'boolean';

  function entry(state,id) {
    if (!int(id,size)) return;
    const raw = own(own(state,'labs'),id);
    const day = own(raw,'day');
    if (!int(day,3000000)) return;
    const prediction = own(raw,'prediction'), first = own(raw,'first'), correct = own(raw,'correct');
    const row = {day};
    if (int(prediction,3)) {
      row.prediction = prediction;
      row.compared = own(raw,'compared') === true;
    }
    if (bool(first) && bool(correct)) {
      row.first = first;
      row.correct = correct;
      row.missed = !first || !correct || own(raw,'missed') === true;
    }
    if (row.prediction !== undefined || row.correct !== undefined) return row;
  }

  function read(state,id) {
    return {day:0,prediction:undefined,compared:false,first:undefined,correct:undefined,missed:false,
      ...entry(state,id)};
  }

  function copy(state) {
    let clean;
    for (let id=0; id<size; id++) {
      const row = entry(state,id);
      if (row) (clean ??= {})[id] = row;
    }
    return clean;
  }

  function update(state,id,action,value,today,save) {
    if (!map(state) || !int(id,size) || !int(today,3000000) || typeof save !== 'function') return false;
    const labs = copy(state) ?? {};
    const row = labs[id] ??= {day:today};
    if (today < row.day) return false;
    if (action === 'predict') {
      if (row.prediction !== undefined || !int(value,3)) return false;
      row.prediction = value;
      row.compared = false;
    } else if (action === 'compare') {
      if (row.prediction === undefined || value !== true) return false;
      if (row.compared) return true;
      row.compared = true;
    } else if (action === 'finish') {
      if (!row.compared || !bool(value)) return false;
      row.first ??= value;
      row.correct = value;
      row.missed = row.missed === true || !value;
      delete row.prediction;
      delete row.compared;
    } else return false;
    row.day = today;
    const previous = own(state,'labs');
    state.labs = labs;
    try { if (save() === true) return true; } catch {}
    if (previous === undefined) delete state.labs;
    else state.labs = previous;
    return false;
  }
  return Object.freeze({read,copy,update});
})();

;
'use strict';

// IDs are stable across lessons, bookmarks, profile imports and shared links.
// All sizes describe uncompressed data only. A bit stream is packed into bytes.
window.LabLessons=(()=>{
  const widths=[80,160,320],colours=[1,4,8,24],rates=[4000,8000,16000],depths=[4,8,16];
  const number=n=>n.toLocaleString('en-GB');
  const dimensions=w=>w+' × '+w*5/8;
  const units=['px','bits per pixel','Hz','bits per sample'];
  const topics=[
    {
      slug:'resolution',title:'Image resolution',action:'Watch the balloon ropes and the distant trees.',
      start:[320,24],end:[160,24],
      prompt:'Halve the width and height. How much pixel data is left?',
      choices:['Half','A quarter','The same amount'],answer:1,
      discovery:'A quarter of the data',
      why:'Half as many rows and half as many pixels in each row leave one pixel for every four. Fine lines lose detail.',
      checks:[
        ['A camera doubles both dimensions. The colour depth stays fixed. How does the pixel data change?',
          ['It doubles.','It stays the same.','It quadruples.'],2,
          'The number of rows doubles and the number of pixels in each row doubles. Together they multiply storage by four.'],
        ['A banner becomes twice as wide but keeps its height and colour depth. How much pixel data does it need?',
          ['Twice as much','Four times as much','The same amount'],0,
          'The number of rows stays fixed. There are twice as many pixels in each row, so there are twice as many bits.'],
        ['A 320 × 200 image is stored at 160 × 400 with the same colour depth. How much pixel data is needed?',
          ['Half as much','The same amount','Twice as much'],1,
          'The width halves while the height doubles. Both sizes contain 64,000 pixels.']
      ]
    },
    {
      slug:'colour-depth',title:'Colour depth',action:'Look for bands of colour in the sky.',
      start:[320,24],end:[320,8],
      prompt:'Go from 24 to 8 bits per pixel. What changes in the sky?',
      choices:['Fewer shades are available.','There are fewer pixels.','The picture gets narrower.'],answer:0,
      discovery:'The same pixels, fewer shades',
      why:'Eight bits give 256 codes per pixel. This palette rounds many shades to the same colour, leaving visible bands. The pixels need a third of the data.',
      checks:[
        ['A game icon needs 32 distinct colours. What is the smallest fixed number of bits per pixel that works?',
          ['4 bits','5 bits','8 bits'],1,
          'Four bits give 16 codes. Five give 32, so all the colours fit without using a sixth bit.'],
        ['A badge needs 17 distinct colours. Why will a 4-bit palette fail?',
          ['The image has too few rows.','Four bits store only four colours.','Four bits give only 16 codes.'],2,
          'Four bits allow 2⁴ = 16 codes. The seventeenth colour needs an extra bit, even in a larger image.'],
        ['A bitmap goes from 8 to 24 bits per pixel at the same dimensions. What happens to the pixel data?',
          ['It triples.','It doubles.','It grows by 16 bytes per pixel.'],0,
          'Each pixel takes three bytes instead of one. The pixel count stays the same.']
      ]
    },
    {
      slug:'sampling-rate',title:'Sampling rate',action:'Listen for the brightness at the start of each note.',
      start:[4000,16],end:[16000,16],
      prompt:'Take four times as many samples per second. What happens to the sound data?',
      choices:['It stays the same.','It doubles.','It quadruples.'],answer:2,
      discovery:'Four times the sound data',
      why:'More frequent readings can capture faster changes. Here, the higher rate keeps more of the high frequencies that brighten each note. Playback still lasts two seconds.',
      checks:[
        ['A bird call loses its highest notes. Which change lets the recorder capture faster changes in the wave?',
          ['Raise the sampling rate.','Make the recording longer.','Use more bits per sample.'],0,
          'More samples per second leave shorter gaps between measurements. Extra bits refine the height measured at each instant.'],
        ['A recorder changes from 8,000 Hz to 16,000 Hz. What happens to the gap between samples?',
          ['It doubles.','It halves.','It stays the same.'],1,
          'Twice as many equally spaced readings must fit into the same second. Each gap is half as long.'],
        ['At the same bits per sample, a mono clip doubles its sampling rate and halves its duration. How much data is needed?',
          ['Twice as much','Half as much','The same amount'],2,
          'Samples per second double but there are half as many seconds. The total sample count stays fixed.']
      ]
    },
    {
      slug:'sampling-resolution',title:'Sampling resolution',action:'Listen to how each note fades away.',
      start:[16000,16],end:[16000,4],
      prompt:'Reduce each sample from 16 bits to 4 bits. What do you lose?',
      choices:['Time between samples','Precision in the measured height','Seconds of playback'],answer:1,
      discovery:'Fewer amplitude levels',
      why:'Four bits give only 16 levels instead of 65,536. Rounding each wave height to a coarser level can make quiet sounds rough or silent.',
      checks:[
        ['A recorder uses 8 bits for each sample. How many different amplitude levels can it represent?',
          ['8','64','256'],2,
          'Eight bits allow 2⁸ = 256 patterns. Each pattern can identify one amplitude level.'],
        ['A recorder uses more bits per sample at the same rate. Why can a quiet note sound smoother?',
          ['Heights are rounded to closer levels.','There are more samples per second.','Playback becomes slower.'],0,
          'More codes divide the same amplitude range into smaller steps. The stored height can be closer to the original.'],
        ['A mono clip changes from 8 bits to 16 bits per sample. The rate and duration stay fixed. How does storage change?',
          ['It stays the same.','It doubles.','It quadruples.'],1,
          'There are just as many samples. Each uses twice as many bits, even though the number of possible levels increases much more.']
      ]
    },
  ];

  function measure(sound,[x,bits]){
    if(!(sound?rates:widths).includes(x)||!(sound?depths:colours).includes(bits))return null;
    const count=sound?2*x:x*(x*5/8);
    const formula=(sound?number(x)+' Hz × 2 s':dimensions(x))+' × '+bits+(bits===1?' bit':' bits')+' ÷ 8';
    return {count,bytes:count*bits/8,formula,
      detail:sound?number(count)+' samples · '+number(2**bits)+' levels':
        number(count)+' pixels · '+number(2**bits)+' possible colours'};
  }
  const label=(id,v)=>id===0?dimensions(v):number(v)+' '+(v===1?'bit per pixel':units[id]);
  const slug=id=>id===null?'#lab':topics[id]?'#lab/'+topics[id].slug:
    id==='images'||id==='sound'?'#lab/'+id:null;
  const preset=(id,values)=>['images','sound'].includes(id)&&Array.isArray(values)&&values.length===2&&
    measure(id==='sound',values)?slug(id)+'/'+values.join('/'):null;
  function decode(hash){
    const [,id,x,bits]=hash.split('/');
    const values=[Number(x),Number(bits)];
    return preset(id,values)===hash?values:undefined;
  }
  function parse(hash){
    if(hash==='#lab')return null;
    if(decode(hash))return hash.split('/')[1];
    return [0,1,2,3,'images','sound'].find(id=>slug(id)===hash);
  }
  const variant=row=>row.correct===undefined?0:row.correct?2:1;
  return Object.freeze({topics,number,dimensions,measure,label,slug,parse,variant,preset,decode,settings:[widths,colours,rates,depths]});
})();

;
'use strict';

// A single original 320 x 200 landscape is the source for every comparison.
// All brush marks are repeatable so only the selected parameter changes.
window.LabImage=(()=>{
  const W=320,H=200;
  let source;
  function landscape(){
    const canvas=document.createElement('canvas');
    canvas.width=W;canvas.height=H;
    const g=canvas.getContext('2d',{willReadFrequently:true});
    let seed=2027;
    const rand=()=>((seed=seed*16807%2147483647)/2147483647);
    function gradient(y,end,...inks){
      const blend=g.createLinearGradient(0,y,0,end);
      inks.forEach((ink,i)=>blend.addColorStop(i/(inks.length-1),ink));
      return blend;
    }
    function fill(ink,d){
      g.fillStyle=ink;g.fill(new Path2D(d));
    }
    function line(ink,width,d){
      g.strokeStyle=ink;g.lineWidth=width;g.stroke(new Path2D(d));
    }
    function rect(ink,x,y,w,h){
      g.fillStyle=ink;g.fillRect(x,y,w,h);
    }
    function oval(ink,x,y,rx,ry=rx){
      g.beginPath();g.ellipse(x,y,rx,ry,0,0,2*Math.PI);g.fillStyle=ink;g.fill();
    }
    function place(x,y,scale,paint){
      g.save();g.translate(x,y);g.scale(scale,scale);paint();g.restore();
    }
    function cloud(){
      fill('#fff5d4','M0 12Q6 8 18 9Q25 0 34 3Q47-11 59 5Q75 2 80 9L99 11Z');
      fill('#ffdeb6','M8 12Q22 9 26 10Q33 1 44 5Q52 4 59 10L83 10Z');
      fill('#fff1c8','M43 16L98 14L81 16Z');
    }
    function pine(x,y,h,ink){
      place(x,y,h/40,()=>{
        fill(ink,'M0-40L4-28L2-29L7-20L4-21L10-11L6-13L12-4L1-6L1 0H-1L-1-6L-12-4L-7-13L-10-12L-4-21L-6-20L-2-29L-4-28Z');
      });
    }
    function fir(x,y,h){
      place(x,y,h/100,()=>{
        fill('#192f45','M-2 0L0-100L2 0Z');
        for(let i=0;i<11;i++){
          const length=6+i*1.9;
          for(const side of [-1,1]){
            g.save();
            g.translate(0,-100+i*7+rand()*3);
            g.scale(side*length/20,1);
            fill(side<0?'#15384b':'#1a4654','M0-2Q9 11 18 12L15 13L22 17L13 16L16 19L0 14Z');
            if(side>0)fill('#477469','M6 6L20 12L15 12L17 14L9 11Z');
            g.restore();
          }
        }
      });
    }
    function balloon(){
      // Backlit silk with curved gores, suspension lines and a wicker basket.
      line('#542742',0.9,'M-12 46L-4 63M-5 48L-2 63M5 48L2 63M12 46L4 63');
      fill('#582c38','M-5 61H5L4 68H-4Z');
      rect('#d5803d',-4,62,4,5);
      rect('#ffcd73',-5,61,10,1.4);
      const canopy=new Path2D('M-9 50C-17 40-36 22-36 4C-36-17-21-31 0-31C21-31 36-17 36 4C36 22 17 40 9 50Z');
      g.save();g.clip(canopy);
      rect(gradient(-31,50,'#ff8133','#f33628','#881034'),-36,-31,72,82);
      const silk=gradient(-31,50,'#fffce0','#ffda8e','#e26d45');
      fill(silk,'M0-31C-15-26-15 3-3 50H3C15 3 15-26 0-31M-4-31C-45-23-30 21-8 50H-5C-23 7-25-23-4-31M4-31C45-23 30 21 8 50H5C23 7 25-23 4-31');
      const shade=g.createLinearGradient(-36,0,36,12);
      shade.addColorStop(0,'#ffdc66bd');shade.addColorStop(.38,'#ffbd3500');
      shade.addColorStop(1,'#650e54a3');
      rect(shade,-36,-31,72,82);
      line('#fef1b56e',1,'M-31-2Q-30-20-15-26M-34 7Q-33 14-31 18');
      line('#64264488',.85,'M-24 33Q0 39 24 33');
      g.restore();
      fill('#5a2844','M-11 48Q0 50 11 48L8 52H-8Z');
      rect('#ffaf4c',-8,52,16,1);
    }

    // Sunset and distant ridges.
    rect(gradient(0,113,'#217cab','#88c6db','#ffcea2','#ff9468','#fa7770'),0,0,W,120);
    const glow=g.createRadialGradient(96,76,15,96,76,96);
    glow.addColorStop(0,'#fff795a3');glow.addColorStop(1,'#fff5bc00');
    rect(glow,0,0,195,120);
    place(-14,23,.92,cloud);place(264,17,.66,cloud);place(111,43,.46,cloud);
    oval('#fffacd',96,77,21);
    fill('#fff0ab','M4 67L42 63L83 66L60 67ZM100 74L127 71L155 73L117 74Z');
    fill(gradient(50,114,'#9a6993','#d77982','#ffba72'),
      'M0 81L26 67L49 84L58 82L81 95L97 101L126 88L139 89L162 67L169 65L180 52L195 75L210 80L228 101L265 82L307 47L320 50V120H0Z');
    fill('#ffe1b6','M147 81L162 67L169 65L180 52L174 71L172 66L165 75L164 71L154 80L158 74ZM278 71L307 47L300 61L296 60L283 69L285 65Z');
    fill('#8a5b8738','M166 84L180 52L181 67L190 79L179 72L177 79L174 74ZM282 80L307 47L320 50L307 56L298 70L300 64Z');
    fill(gradient(56,120,'#6f5886','#ad7e97','#f8b094'),
      'M0 54Q27 63 42 84L57 93L73 98L91 109H116Q139 94 152 97L180 84L197 88L243 113L273 82L320 64V120H0Z');
    fill('#526784','M0 74Q26 82 38 98L61 106L87 116H0ZM135 115Q157 100 186 102T232 95L281 78L320 75V120Z');
    fill('#2a5666','M0 92L54 111L77 117H0ZM186 119L259 99L320 86V123Z');
    for(let i=0;i<90;i++){
      const x=220+rand()*102;
      pine(x,117-(x-220)*.25,5+rand()*12,'#2a5666');
    }
    line('#4a4964',1.15,'M108 30Q113 29 116 34Q118 28 123 28M126 23Q129 22 131 25Q132 21 136 21M90 41Q94 40 96 44Q97 40 100 39');
    place(222,36,.9,balloon);
    place(147,60,.24,balloon);

    // Reflect the landscape a scan line at a time. Ripples widen towards us.
    const lake=116;
    rect(gradient(lake,H,'#ffc790','#55cbd1','#208eae','#154c6b'),0,lake,W,H-lake);
    const reflection=document.createElement('canvas');
    reflection.width=W;reflection.height=lake;
    reflection.getContext('2d',{willReadFrequently:true}).drawImage(canvas,0,0);
    g.globalAlpha=.43;
    for(let y=0;y<H-lake;y++){
      const shift=(rand()-.5)*(3+y*.28);
      g.drawImage(reflection,0,lake-1-y,W,1,Math.round(shift),lake+y,W,1);
    }
    g.globalAlpha=1;
    for(let i=0;i<260;i++){
      const y=rand()*84,len=2+rand()*(5+y*.14);
      rect(i%3?'#ffeed257':'#1649773d',rand()*W,lake+y,len,.25+rand()*.9);
      if(i<140){
        const x=96+(rand()-.5)*(18+y*.58);
        rect(i%3?'#ffdb84':'#fffccd',x-len/2,lake+y,len,.4+rand()*1.1);
      }
    }
    fill('#153e50','M248 124Q269 116 283 113L320 103V125Z');
    for(let i=0;i<15;i++){
      const x=270+rand()*55;
      pine(x,124-(x-270)*.1,(x-270)*.8+rand()*20,'#153e50');
    }
    // Boat, sails and wake.
    fill('#ffefc8','M25 154Q77 147 129 150L122 152Z');
    fill('#3a394f','M93 144Q112 147 131 143L124 150H99Z');
    rect('#ff9950',99,146,25,1);
    rect('#523345',110,109,1.1,36);
    fill('#fff8cb','M112 109Q117 131 131 141L112 143ZM108 118L94 141L108 143Z');
    fill('#ff8350','M110 109L103 111L110 113ZM112 133L123 131L126 135L112 137Z');
    line('#ffe9ae',1,'M98 156H126M103 159H119M109 163H123');

    // Wildflowers along the near bank frame the open water.
    fill('#123f4a','M0 153Q66 175 100 184L180 200H0ZM188 200Q272 188 320 157V200Z');
    for(let i=0;i<22;i++){
      const x=rand()*59;
      pine(x,165+x*.25,21+rand()*45,'#1e5961');
    }
    fir(17,179,118);fir(46,178,81);
    for(let i=0;i<380;i++){
      const x=rand()*320,y=169+rand()*38+28*Math.sin(x/100);
      if(y>207)continue;
      const h=5+rand()*14,dx=rand()*16-8;
      const ink=['#28575b','#599463','#0e3948','#98bc61'][i%4];
      line(ink,1.3,'M'+x+' '+y+'l'+dx+' -'+h);
      if(i%4===0){
        const petal=['#ff5743','#ffb92e','#fff3c3'][i%3],r=.8+rand()*1.6;
        oval(petal,x+dx-r*.62,y-h-.3,r);
        oval(petal,x+dx+r*.62,y-h-1,r);
        oval('#ffdb59',x+dx,y-h,.9);
      }
    }
    return g.getImageData(0,0,W,H).data;
  }

  // Four bits index a fixed, scene-specific palette. Eight bits use RGB332.
  const palette=[0x123746,0x2b5769,0x4888a9,0x60a8b9,0x99d1d4,0x757393,0xb28b92,0x538764,
    0x803249,0xd84c36,0xff9057,0xffbe74,0xfee0a9,0xfff9d0,0xefa19a,0x4a374a];
  function colour(r,g,b,bits){
    if(bits===1)return 299*r+587*g+114*b>=127500?0xffffff:0;
    if(bits===4){
      let distance=Infinity,best;
      for(const ink of palette){
        const diff=(r-(ink>>16))**2+(g-(ink>>8&255))**2+(b-(ink&255))**2;
        if(diff<distance){distance=diff;best=ink;}
      }
      return best;
    }
    if(bits===8){
      r=Math.round(Math.round(r*7/255)*255/7);
      g=Math.round(Math.round(g*7/255)*255/7);
      b=Math.round(b/85)*85;
    }
    return (r<<16)|(g<<8)|b;
  }
  function rasterise(rgba,width,bits){
    if(![320,160,80].includes(width)||![1,4,8,24].includes(bits))throw RangeError('Invalid bitmap settings');
    const stride=W/width,n=stride*stride;
    const result=new Uint8ClampedArray(W*H*4/n);
    let out=0;
    // Average non-overlapping source blocks before palette lookup.
    for(let y=0;y<H;y+=stride)for(let x=0;x<W;x+=stride){
      let r=0,g=0,b=0;
      for(let dy=0;dy<stride;dy++)for(let dx=0;dx<stride;dx++){
        const i=((y+dy)*W+x+dx)*4;
        r+=rgba[i];g+=rgba[i+1];b+=rgba[i+2];
      }
      const ink=colour(Math.round(r/n),Math.round(g/n),Math.round(b/n),bits);
      result[out++]=ink>>16;
      result[out++]=ink>>8&255;
      result[out++]=ink&255;
      result[out++]=255;
    }
    return result;
  }
  function draw(canvas,width,bits){
    source??=landscape();
    const pixels=rasterise(source,width,bits);
    canvas.width=width;canvas.height=width*H/W;
    canvas.getContext('2d').putImageData(new ImageData(pixels,width),0,0);
  }
  return Object.freeze({draw,rasterise});
})();

;
'use strict';

// A two-second mono chime. Each recorded sample uses the same musical clock
// so changing the rate never changes the melody or its duration.
window.LabSound=(()=>{
  const rates=[4000,8000,16000];
  const notes=[[0,392],[0.56,493.88],[1.12,587.33]];
  // Harmonic, relative amplitude, phase. Upper harmonics fade first.
  const voices=[[1,1,0],[2,.23,.7],[3,.14,2.5],[5,.17,.3],[6,.14,3.2],[9,.1,1],[12,.09,4]];
  function make(rate,bits){
    if(!rates.includes(rate)||![4,8,16].includes(bits))throw new RangeError('Unknown recording setting');
    const samples=new Float32Array(rate*2);
    const scale=2**(bits-1);
    for(const [start,frequency] of notes){
      const offset=Math.round(start*rate);
      // Band-limit before sampling. Allow room for the attack envelope
      // below the highest representable frequency.
      for(const [n,level,phase] of voices){
        if(n*frequency>=.46*rate)continue;
        const step=2*Math.PI*frequency*n/rate;
        const decay=Math.exp(-(4.4+.36*n)/rate);
        let amplitude=.46*level;
        for(let i=offset;i<samples.length;i++){
          const j=i-offset;
          const rise=j<.018*rate ? .5-.5*Math.cos(Math.PI*j/(.018*rate)):1;
          samples[i]+=rise*amplitude*Math.sin(step*j+phase);
          amplitude*=decay;
        }
      }
    }
    // Round the final mix onto the signed sample grid, including true zero.
    for(let i=0;i<samples.length;i++){
      const tail=Math.min(1,(samples.length-1-i)/(.055*rate));
      samples[i]=Math.round(samples[i]*tail*scale)/scale||0;
    }
    return samples;
  }

  // Some audio devices cannot play a 4 kHz buffer directly. Reconstruct
  // the recorded samples at 48 kHz with a short Lanczos filter so playback
  // preserves timing without adding high-pitched copies of the melody.
  function playbackBuffer(ctx,samples,rate){
    const stride=48000/rate;
    const buffer=ctx.createBuffer(1,samples.length*stride,48000);
    const data=buffer.getChannelData(0);
    for(let i=0;i<samples.length;i++)data[i*stride]=samples[i];
    const radius=16;
    for(let phase=1;phase<stride;phase++){
      for(let k=1-radius;k<=radius;k++){
        const x=Math.PI*(phase/stride-k);
        const weight=Math.sin(x)/x*Math.sin(x/radius)/(x/radius);
        const end=Math.min(samples.length,samples.length-k);
        for(let i=Math.max(0,-k);i<end;i++){
          data[i*stride+phase]+=weight*samples[i+k];
        }
      }
    }
    return buffer;
  }

  let context,active;
  function stop(){
    const source=active;
    if(!source)return;
    active=null;
    source.onended=null;
    try{source.stop();}catch{}
    source.disconnect();
  }

  async function play(samples,rate,onEnd){
    stop();
    if(!rates.includes(rate)||!(samples instanceof Float32Array)||samples.length!==2*rate){
      throw new RangeError('Expected a two-second recording');
    }
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)throw new Error('Audio is unavailable in this browser');
    if(!context||context.state==='closed')context=new Audio();
    const source=context.createBufferSource();
    active=source;
    try{
      source.buffer=playbackBuffer(context,samples,rate);
      source.connect(context.destination);
      source.onended=()=>{
        if(active!==source)return;
        active=null;
        source.disconnect();
        onEnd?.();
      };
      // Start and resume in the same tap, including on mobile Safari.
      source.start();
      if(context.state!=='running'){
        let timer;
        try{
          await Promise.race([context.resume(),new Promise((_,reject)=>{
            timer=setTimeout(()=>reject(new Error('Audio did not start')),3000);
          })]);
        }finally{clearTimeout(timer);}
        if(context.state!=='running')throw new Error('Audio is paused');
      }
    }catch(error){
      if(active!==source)return;
      stop();
      throw error;
    }
  }

  // Each column spans the same time at all three rates. Keep one fixed
  // vertical scale for both recordings. The two layers show peak and RMS.
  function draw(canvas,samples,rate,color){
    const ctx=canvas.getContext('2d');
    if(!ctx)return;
    const {width,height}=canvas;
    const count=120,step=width/count,mid=height/2;
    ctx.clearRect(0,0,width,height);
    ctx.save();
    ctx.lineCap='round';
    ctx.strokeStyle=color;
    ctx.lineWidth=step*.68;
    const levels=[];
    for(let col=0;col<count;col++){
      const start=Math.floor(col*rate*2/count),end=Math.floor((col+1)*rate*2/count);
      let peak=0,sum=0;
      for(let i=start;i<end;i++){
        peak=Math.max(peak,Math.abs(samples[i]));
        sum+=samples[i]*samples[i];
      }
      levels.push([peak,Math.sqrt(sum/(end-start))]);
    }
    for(let layer=0;layer<2;layer++){
      ctx.globalAlpha=layer===0 ? .35:1;
      ctx.beginPath();
      for(let col=0;col<count;col++){
        const x=(col+.5)*step,y=Math.max(.5,levels[col][layer]*mid*1.32);
        ctx.moveTo(x,mid-y);
        ctx.lineTo(x,mid+y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  return Object.freeze({make,play,stop,draw});
})();

;
'use strict';

// Nothing is recorded or fetched. Playback only starts on an explicit tap.
window.LabMedia=(()=>{
  const {number,dimensions,measure}=window.LabLessons;
  let release;
  function stop(){
    release?.();release=undefined;
    window.LabSound.stop();
  }
  window.addEventListener('pagehide',stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});

  function samplesView(canvas,data,rate){
    // A two-millisecond slice of the first note. Dots are recorded values,
    // with a fixed time axis and vertical scale across settings.
    const ctx=canvas.getContext('2d'),{width:w,height:h}=canvas;
    if(!ctx)return;
    ctx.clearRect(0,0,w,h);
    ctx.fillStyle='#c7c9ee';
    for(let j=1;j<8;j++)ctx.fillRect(j*w/8,0,2,h);
    ctx.fillRect(0,h/2-1,w,2);
    const n=rate/500,from=rate/20;
    for(let i=0;i<n;i++){
      const x=(i+.5)*w/n,y=(.5-data[from+i]*.7)*h;
      ctx.fillStyle='#9c94dd';
      ctx.fillRect(x-2,h/2,4,y-h/2);
      ctx.fillStyle='#5140a2';
      ctx.beginPath();ctx.arc(x,y,9,0,Math.PI*2);ctx.fill();
    }
  }

  function mount(host,sound,{add,button,id}){
    const box=add(host,'div','lab-media '+(sound?'lab-audio':'lab-picture'));
    const canvas=add(box,'canvas','');
    canvas.setAttribute('role','img');
    const caption=add(box,'div','lab-caption');
    const spec=add(caption,'span','');
    const err=add(box,'p','lab-audio-error');
    err.setAttribute('role','status');
    let samples,rate,bits,playing=false,zoom=false,toggle,play;
    function drawSound(){
      const hint=zoom?number(rate/500)+' recorded values in 2 ms':'Two seconds of three rising notes';
      canvas.setAttribute('aria-label',hint+' at '+number(rate)+' Hz, '+bits+' bits per sample.');
      if(zoom)samplesView(canvas,samples,rate);
      else window.LabSound.draw(canvas,samples,rate,'#5b49b4');
      toggle.textContent=zoom?'Full wave':'Zoom to 2 ms';
      const fixed=id===2?' · '+bits+' bits':id===3?' · '+number(rate)+' Hz':'';
      spec.textContent=zoom?(rate/500)+' samples in 2 ms':'2 s · Mono'+fixed;
    }
    if(sound){
      canvas.width=960;canvas.height=300;
      toggle=button(caption,'lab-zoom','',()=>{zoom=!zoom;drawSound();});
      function reset(){
        playing=false;
        play.textContent='Play';play.classList.remove('playing');
      }
      play=button(box,'lab-play','Play',()=>{
        const pause=playing;
        stop();
        if(pause)return;
        err.textContent='';
        playing=true;release=reset;
        play.textContent='Stop';play.classList.add('playing');
        window.LabSound.play(samples,rate,reset).catch(()=>{
          reset();err.textContent='Audio could not start. Use the waveform or tap Play to try again.';
        });
      });
    }
    return settings=>{
      stop();err.textContent='';
      const [x,depth]=settings;
      if(sound){
        rate=x;bits=depth;
        samples=window.LabSound.make(x,depth);drawSound();
      }else{
        try{
          window.LabImage.draw(canvas,x,depth);
        }catch{
          canvas.hidden=true;
          err.textContent='Your browser cannot show the preview. You can still compare the data sizes.';
        }
        spec.textContent=dimensions(x)+' · '+depth+(depth===1?' bit':' bits')+' per pixel';
        canvas.setAttribute('aria-label','Mountain lake and hot air balloon at sunset. '+spec.textContent);
      }
    };
  }
  function meter(host,sound,add,folded=false){
    const detail=add(host,'details','lab-formula');
    add(detail,'summary','','How is this calculated?');
    const area=add(folded?detail:host,'div','lab-meter');
    if(!folded)host.insertBefore(area,detail);
    area.setAttribute('aria-live','polite');area.setAttribute('aria-atomic','true');
    const row=add(area,'div','lab-bytes');
    const copy=add(row,'span','',sound?'Sound data':'Pixel data');
    const total=add(row,'strong','');
    const line=add(area,'p','');
    const formula=add(detail,'strong','');
    add(detail,'p','',sound?'One channel, two seconds. Divide by 8 to convert bits to bytes. No compression or file header.':
      'Width × height gives the pixel count. Divide the bits by 8 for bytes. This excludes compression, headers and any palette table.');
    return settings=>{
      const info=measure(sound,settings);
      total.textContent=number(info.bytes)+' bytes';
      copy.title=info.formula;
      line.textContent=info.detail;
      formula.textContent=info.formula+' = '+number(info.bytes)+' bytes';
    };
  }
  return Object.freeze({mount,meter,stop});
})();

;
'use strict';

window.CSLab=(()=>{
  const {topics,settings,variant,number,measure,label,slug,parse}=window.LabLessons;
  const {read,update}=window.LabLog;
  const media=window.LabMedia;
  const all=state=>topics.map((topic,id)=>({id,...read(state,id)}));
  const done=state=>all(state).filter(row=>row.correct).length;
  const misses=state=>all(state).filter(row=>row.missed).sort((a,b)=>a.correct-b.correct);
  const describe=ref=>({ref,kind:'lab',type:'CS Lab',topic:topics[ref.id].title,prompt:topics[ref.id].prompt,action:'Open lab'});
  const art=(host)=>{
    const ns='http://www.w3.org/2000/svg';
    function svg(parent,tag,attrs){
      const node=document.createElementNS(ns,tag);
      for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
      parent.append(node);return node;
    }
    const icon=svg(host,'svg',{class:'case-art',viewBox:'0 0 72 60','aria-hidden':'true'});
    const path=(d,fill)=>svg(icon,'path',{d,fill});
    const dot=(cx,cy,r,fill)=>svg(icon,'circle',{cx,cy,r,fill});
    svg(icon,'ellipse',{cx:36,cy:54,rx:26,ry:4,fill:'#d5ccec'});
    const ink='#343468';
    path('M25 7H45V23L60 44Q66 55 53 55H17Q4 55 10 44L25 23Z',ink);
    path('M29 11H41V24L56 46Q59 51 52 51H18Q11 51 14 46L29 24Z','#f4feff');
    path('M15 45L23 34Q29 30 36 34Q42 38 48 34L56 46Q59 51 52 51H18Q11 51 14 46Z','#7e64db');
    svg(icon,'rect',{x:21,y:5,width:28,height:8,rx:4,fill:ink});
    svg(icon,'rect',{x:24,y:7,width:22,height:3,rx:1.5,fill:'#b0aff7'});
    dot(29,42,4,'#faf3ff');dot(41,45,2,'#faf3ff');dot(37,29,3,'#aca0f3');
    dot(14,20,4,'#249785');dot(9,30,2,'#249785');
    path('M57 9L60 17 68 20 60 23 57 31 54 23 46 20 54 17Z','#ffad28');
  };
  function tile(host,state,open,{button,add}){
    host.classList.add('with-lab');
    const b=button(host,'case-tile lab-tile','',()=>open(null));
    b.dataset.lab='menu';art(b);
    const copy=add(b,'span','case-tile-text');
    add(copy,'strong','','CS Lab');
    const count=done(state);
    const resume=all(state).some(row=>row.prediction!==undefined);
    add(copy,'small','',resume?'Continue lab':count?count+' / 4 solved':'Images & sound');
  }
  function mistakes(host,rows,open,{button,add}){
    if(!rows.length)return;
    const group=add(host,'details','book-group case-misses lab-misses');
    const count=rows.filter(row=>!row.correct).length;
    group.open=count>0;
    add(group,'summary','',count?'CS Lab · '+count+' to retry':'CS Lab · All corrected');
    for(const row of rows){
      const article=add(group,'article','mistake'),line=add(article,'div','book-line');
      const copy=add(line,'div','');
      add(copy,'strong','',topics[row.id].title);
      add(copy,'span','book-date',row.correct?'Corrected':'Quick check');
      const text=row.prediction!==undefined?'Continue':row.correct?'Revisit':'Retry';
      button(line,'small-btn',text,()=>open(row.id,'mistakes')).dataset.retryLab=row.id;
    }
  }

  function menu(host,{state,open,button,add}){
    add(host,'h1','','CS Lab');
    add(host,'p','lab-sub','Make a prediction, try it out and check what you learnt.');
    const group=add(host,'div','lab-pair');
    for(const sound of [false,true]){
      const card=add(group,'section','lab-card');
      const cover=add(card,'div','lab-cover'+(sound?' lab-sound-cover':''));
      const canvas=add(cover,'canvas','');
      canvas.setAttribute('aria-hidden','true');
      if(sound){
        canvas.width=960;canvas.height=300;
        window.LabSound.draw(canvas,window.LabSound.make(16000,16),16000,'#6248b8');
      }else{
        try{window.LabImage.draw(canvas,320,24);}catch{cover.hidden=true;}
      }
      const line=add(card,'div','lab-card-title');
      add(line,'h2','',sound?'Sound':'Images');
      const name=sound?'sound':'images';
      const explore=button(line,'lab-explore','Free play',()=>open(name));
      explore.setAttribute('aria-label','Free play with '+name);
      explore.dataset.explore=name;
      for(const id of sound?[2,3]:[0,1]){
        const log=read(state,id);
        const b=button(card,'lab-topic','',()=>open(id));
        b.dataset.lesson=id;
        add(b,'span','',topics[id].title);
        const resume=log.prediction!==undefined;
        const status=resume?'Continue':log.correct?'Solved':log.correct===false?'Retry':'';
        if(status)add(b,'small',!resume&&log.correct?'solved':'',status);
        add(b,'span','lab-chevron').setAttribute('aria-hidden','true');
      }
    }
  }
  function segmented(host,title,options,selected,onchange,{add,button}){
    const line=add(host,'div','lab-options');
    line.setAttribute('role','group');line.setAttribute('aria-label',title);
    function apply(i){
      for(const [j,b] of buttons.entries())b.setAttribute('aria-pressed',i===j);
    }
    const buttons=options.map((option,i)=>button(line,'lab-switch',option,()=>{
      if(onchange(i)!==false)apply(i);
    }));
    apply(selected);
    return line;
  }
  function sandbox(host,bar,sound,api){
    const {add,button,id,initial}=api;
    const share=button(bar,'lab-copy','Copy link',copy);
    const message=add(host,'div','lab-copy-note');
    message.setAttribute('role','status');
    add(host,'h2','case-prompt',sound?'Sound studio':'Image studio');
    const show=media.mount(host,sound,api);
    const controls=add(host,'div','lab-controls');
    const report=media.meter(host,sound,add);
    const values=initial??(sound?[16000,16]:[320,24]);
    const target=()=>window.LabLessons.preset(id,values);
    async function copy(){
      // No query string, profile, score, saved answer or arbitrary text.
      const preset=target();
      const url=new URL(location.pathname,location.origin);
      url.hash=preset;
      message.replaceChildren();
      try{
        await navigator.clipboard.writeText(url.href);
        if(preset===target())share.textContent='Copied';
      }catch{
        if(preset!==target()||!message.isConnected)return;
        const box=add(message,'input','');
        box.setAttribute('aria-label','Copy this settings link');
        box.readOnly=true;box.value=url.href;box.select();
      }
    }
    function apply(){
      share.textContent='Copy link';message.replaceChildren();
      try{history.replaceState({labTarget:target()},'',target());}catch{}
      show(values);report(values);
    }
    for(const axis of [0,1]){
      const id=axis+(sound?2:0),title=topics[id].title;
      const unit=['',' · bits per pixel',' · Hz',' · bits per sample'][id];
      add(controls,'strong','',title+unit);
      const valuesForAxis=settings[id];
      const names=valuesForAxis.map(v=>id===0?label(id,v):number(v));
      segmented(controls,title+unit,names,valuesForAxis.indexOf(values[axis]),i=>{
        if(values[axis]===valuesForAxis[i])return;
        values[axis]=valuesForAxis[i];apply();
      },api);
    }
    apply();
  }
  function compare(host,id,api,advance){
    const {state,add,button,day,save}=api;
    const item=topics[id],sound=id>1,axis=id%2;
    const row=read(state,id);
    let current=row.compared?1:0;
    add(host,'h2','case-prompt',item.action);
    const preview=media.mount(host,sound,api);
    const values=[item.start,item.end];
    const text=values.map(s=>label(id,s[axis]));
    const switches=segmented(host,item.title,text,current,change,api);
    const note=add(host,'p','lab-tip');
    note.setAttribute('role','status');
    const meter=media.meter(host,sound,add,true);
    const finding=add(host,'section','lab-discovery');
    const caption=row.prediction===item.answer?'Your prediction matched':'You predicted “'+item.choices[row.prediction]+'”';
    add(finding,'small','',caption);
    add(finding,'strong','',item.discovery);
    add(finding,'p','',item.why);
    const next=button(host,'primary lab-next','Quick check',advance);
    const sizes=values.map(s=>number(measure(sound,s).bytes)+' bytes');
    add(switches.children[0],'small','',sizes[0]);
    const size=add(switches.children[1],'small','');
    function render(){
      preview(values[current]);meter(values[current]);
      note.textContent='';
      size.textContent=row.compared?sizes[1]:'Try this setting';
      if(row.compared)note.textContent=text[current]+' · '+sizes[current]+'. '+item.discovery+'.';
      note.classList.toggle('case-read',row.compared);
      finding.hidden=next.hidden=!row.compared;
    }
    function change(i){
      if(current===i)return;
      // The original has been rendered. Record a comparison only on selecting
      // the altered setting. A failed write keeps the original on screen.
      if(!row.compared&&!update(state,id,'compare',true,day(),save)){
        note.textContent='Could not save this change. Please try again.';return false;
      }
      current=i;row.compared=true;render();
    }
    switches.classList.add('lab-compare');
    render();
  }

  function render(host,api){
    const {id,source,state,add,button,open,exit,day,save,marks,view,remember,persistent}=api;
    const item=topics[id];
    const hub=id===null;
    const parent=source==='today'?'Today':source==='mistakes'?'Mistakes':source==='saved'?'Saved':hub?'Practice':'CS Lab';
    const back=source==='skills'&&!hub?()=>open(null):exit;
    const panel=add(host,'section','lesson case-panel lab-panel'+(hub?' lab-hub':''));
    const bar=add(panel,'div','case-bar');
    button(bar,'exit','‹ '+parent,back);
    add(bar,'strong','',hub?'':item?item.title:'Free play');
    if(item)marks.mount(bar,{kind:'lab',id},{compact:true,label:item.title});
    if(hub){
      add(bar,'span','lab-progress',done(state)+' / 4 solved');
      menu(panel,api);return;
    }
    if(!item){sandbox(panel,bar,id==='sound',api);return;}
    const progress=add(panel,'div','case-progress');
    for(let i=0;i<3;i++)add(progress,'i','');
    const stage=add(panel,'div','case-stage');
    const old=read(state,id);
    const restore=view?.step==='result'&&old.prediction===undefined&&old.correct!==undefined&&item.checks[view.index];
    const index=restore?view.index:variant(old);
    const [question,choices,key,reason]=item.checks[index];

    function draw(step,selected){
      media.stop();
      remember({step,index});
      const row=read(state,id);
      stage.replaceChildren();stage.dataset.step=step;
      const n=['predict','compare','check','result'].indexOf(step);
      [...progress.children].forEach((e,i)=>e.classList.toggle('lit',n>i));
      add(stage,'p','eyebrow',n<3?['1 of 3 · Predict','2 of 3 · Compare','3 of 3 · Quick check'][n]:'Lab result');
      if(step==='predict'){
        const prompt=add(stage,'h2','case-prompt',item.prompt);
        window.ExamLayout?.preview(prompt);
        media.mount(stage,id>1,api)(item.start);
        window.CasePractice.choose(stage,{question:'Your prediction',choices:item.choices,kind:'reasons',cta:'Test my prediction',submit:value=>{
          if(!update(state,id,'predict',value,day(),save))return false;
          draw('compare');return true;
        }});
        add(stage,'p','case-stats','Predictions are ungraded.');
      }else if(step==='compare'){
        compare(stage,id,api,()=>draw('check'));
      }else if(step==='check'){
        const prompt=add(stage,'h2','case-prompt',question);
        window.ExamLayout?.preview(prompt);
        window.CasePractice.choose(stage,{question:'Choose one answer',choices,kind:'reasons',cta:'Check answer',submit:value=>{
          if(!update(state,id,'finish',value===key,day(),save))return false;
          draw('result',value);return true;
        }});
        button(stage,'lab-link','Compare again',()=>draw('compare'));
      }else{
        const verdict=add(stage,'div','lab-result'+(row.correct?'':' review'));
        art(verdict);
        const summary=add(verdict,'div','');
        add(summary,'h2','',row.correct?(row.missed?'Corrected':done(state)===4?'All four labs solved!':'Lab solved'):'One more look');
        add(summary,'p','',persistent?row.correct?done(state)+' / 4 labs solved':'Saved in Mistakes':'Progress is temporary');
        const prompt=add(stage,'p','lab-question',question);
        window.ExamLayout?.preview(prompt);
        const solution=add(stage,'div','case-solution');
        if(!row.correct&&selected!==undefined)add(solution,'p','case-incorrect','You chose “'+choices[selected]+'”');
        add(solution,'strong','case-best',choices[key]);
        add(solution,'p','',reason);
        const next=all(state).filter(r=>r.id!==id&&!r.correct);
        const suggestion=next.find(r=>r.prediction!==undefined)??next[0];
        if(source!=='skills')button(stage,'primary','Back to '+parent,exit);
        else if(!row.correct)button(stage,'primary','Try this lab again',()=>open(id));
        else if(suggestion)button(stage,'primary','Next · '+topics[suggestion.id].title,()=>open(suggestion.id));
        else button(stage,'primary','Back to CS Lab',back);
        if(source==='skills')button(stage,'lab-link','Try your own settings',()=>open(id>1?'sound':'images'));
      }
      const title=stage.querySelector('h2');
      title.tabIndex=-1;title.focus({preventScroll:true});
      if(window.scrollY>panel.offsetTop)panel.scrollIntoView({block:'start',behavior:'instant'});
    }
    draw(restore?'result':old.prediction===undefined?'predict':
      old.compared&&view?.step==='check'?'check':'compare');
  }
  return Object.freeze({slug,parse,tile,describe,misses,mistakes,render});
})();

;
'use strict';

// Field positions are part of shared questions. Keep their order stable.
window.StudioBits=(()=>{
  const digits=[...'0123456789ABCDEF'];
  const nibble=digits.map((_,i)=>i.toString(2).padStart(4,'0'));
  const letters=[...'BCDEFGHIJKLMNOPQRSTUVWXYZ'];
  const field=(name,values)=>Object.freeze({name,values:Object.freeze(values)});
  function tool(name,left,right,build){
    return Object.freeze({
      name,fields:Object.freeze([left,right]),
      make(a,b){
        if(!Number.isInteger(a)||a<0||a>=left.values.length||
           !Number.isInteger(b)||b<0||b>=right.values.length)return null;
        return build(a,b);
      }
    });
  }

  const hex=tool('Hex to denary',field('Left digit',digits.slice(1)),field('Right digit',digits),(a,b)=>{
    const high=a+1,word=digits[high]+digits[b],answer=16*high+b;
    const codes=[...new Set([high,b])].filter(n=>n>=10).map(n=>digits[n]+' = '+n);
    const key=codes.length?codes.join(' and ')+'. ':'';
    const traps=[
      {value:10*high+b,label:'Count in tens',
        why:'Multiplying the left digit by 10 uses decimal place values. A hexadecimal pair counts in sixteens.'},
      {value:high+b,label:'Add the digits',
        why:'Adding the two digit values gives them equal weight. Each unit in the left place is worth 16.'}
    ];
    // A reversal can reproduce the original or an existing distractor.
    const swapped=b*16+high;
    traps.push(swapped!==answer&&!traps.some(t=>t.value===swapped)?
      {value:swapped,label:'Swap the digits',
        why:'This is the value of '+digits[b]+digits[high]+'. The left digit in '+word+' belongs in the sixteens place.'}:
      {value:15*high+b,label:'Use base fifteen',
        why:'F has value 15. Counting zero as well gives 16 different digits and a place weight of 16.'});
    return {
      prompt:'Convert the hexadecimal byte '+word+' into unsigned denary.',
      answer,unit:'',hint:'The left digit counts groups of sixteen. The right digit counts units.',
      why:key+'The place weights are 16 and 1, so '+high+' × 16 + '+b+' = '+answer+'.',
      traps
    };
  });

  const signed=tool('Two’s complement',field('First four bits',nibble.slice(8)),field('Last four bits',nibble),(a,b)=>{
    const word=nibble[a+8]+nibble[b],low=16*a+b,answer=low-128;
    const terms=[64,32,16,8,4,2,1].filter(weight=>low&weight);
    const why=low===0?'The only set bit is the leftmost one. Its weight is −128.':
      'The leftmost bit contributes −128. Adding the other set bits gives −128 + '+terms.join(' + ')+' = −'+(-answer)+'.';
    // Sign and magnitude gives negative zero at 10000000 and agrees with
    // two’s complement at 11000000. Ignoring the sign works as a trap there.
    const signTrap=low===0||low===64?
      {value:low,label:'Drop the leading bit',
        why:'The last seven bits alone give '+low+'. Include the leading bit’s contribution of −128.'}:
      {value:-low,label:'Use sign and magnitude',
        why:'Treating the leading 1 as a minus sign gives −'+low+'. In two’s complement it has the place value −128.'};
    return {
      prompt:'Convert the 8-bit two’s complement integer '+word+' into denary.',
      answer,unit:'',hint:'Use a negative weight for the leftmost bit and positive weights for the other bits.',
      why,traps:[
        {value:low+128,label:'Read as unsigned',
          why:'The unsigned reading gives the leading bit a weight of +128. Its signed weight here is −128.'},
        signTrap,
        {value:answer+1,label:'Invert without adding one',
          why:'Flipping all eight bits gives '+(127-low)+'. Add 1 to find the magnitude before applying the minus sign.'}
      ]
    };
  });

  const ascii=tool('ASCII codes',field('Letter',letters),field('Case',['Uppercase','Lowercase']),(a,b)=>{
    const start=b?'a':'A',base=b?97:65,offset=a+1;
    const letter=b?letters[a].toLowerCase():letters[a],other=b?letters[a]:letters[a].toLowerCase();
    const answer=base+offset;
    return {
      prompt:'In ASCII, A has code 65 and a has code 97. Within each case, letters have consecutive codes in alphabetical order.\nGive the denary ASCII code for the '+(b?'lower-case ':'upper-case ')+'letter '+letter+'.',
      answer,unit:'',hint:'Count moves from the first letter of the same case. The starting letter is zero moves away.',
      why:letter+' is '+offset+(offset===1?' step':' steps')+' after '+start+'. Add the offset to the starting code. '+base+' + '+offset+' = '+answer+'.',
      traps:[
        {value:other.charCodeAt(0),label:'Switch the case',
          why:'This code represents '+other+'. The uppercase and lowercase codes for a letter differ by 32.'},
        {value:answer+1,label:'Count the starting letter',
          why:'Counting '+start+' as the first move adds one extra step. The first move takes you to '+(b?'b':'B')+'.'},
        {value:offset+1,label:'Use the alphabet position',
          why:'This is the letter’s position in the alphabet. Its ASCII code starts from the code for '+start+' plus the number of moves.'}
      ]
    };
  });
  return Object.freeze([hex,signed,ascii]);
})();

;
'use strict';

// Shared links store the two field indices. Append new choices to each list.
window.StudioMedia=(()=>{
  const sizes=[[16,8],[8,8],[8,12],[16,12],[16,16],[24,8],[24,12],[24,16],
    [24,24],[32,12],[32,16],[32,24],[32,32]];
  const colours=[16,2,3,4,5,8,12,17,32,64,100,128,200,256];
  const rates=[8,4,12,16,20,24,32,40,48];
  const depths=[8,4,12,16,24];
  const left=['AABBA','AAABB','ABCCC','AABCC','BBBCC','CCCAA','ABBCA','BCABB','CACCA','ACBBC'];
  const right=['ACCBA','AABCC','ABBBA','BBBAA','BAAAC','BBBCC','CCABB','CAAAB','CBBCA','CCBBC'];

  function family(name,fields,generate){
    return {name,fields,make(a,b){
      if(![a,b].every((v,i)=>Number.isInteger(v)&&v>=0&&v<fields[i].values.length))return null;
      return generate(a,b);
    }};
  }

  const bitmap=family('Bitmap size',[
    {name:'Dimensions',values:sizes.map(size=>size.join(' × '))},
    {name:'Palette size',values:colours.map(String)}
  ],(a,b)=>{
    const [w,h]=sizes[a],n=colours[b];
    const depth=Math.ceil(Math.log2(n)),bits=w*h*depth;
    const depthRule=depth===1?'One bit gives two codes.':
      `${depth} bits give ${2**depth} codes. One fewer bit gives only ${2**(depth-1)}.`;
    return {
      prompt:`A ${w} × ${h} bitmap has a palette of ${n} colours. Use the fewest bits per pixel that can index the whole palette.\nCalculate the size of the packed pixel data in bytes.`,
      answer:bits/8,unit:'bytes',
      hint:'Find the fewest bits that give enough colour codes. Count all pixels before converting to bytes.',
      why:`${depthRule} ${w} × ${h} × ${depth} ÷ 8 = ${bits/8} bytes.`,
      traps:[
        {value:bits,label:'Bits as bytes',why:`${bits} is the number of bits. Eight bits fit in one byte.`},
        {value:w*depth/8,label:'One row only',why:`That covers a single row of ${w} pixels. There are ${h} rows.`},
        {value:w*h*(depth+1)/8,label:'One extra bit',
          why:`${depth+1} bits per pixel would give ${2**(depth+1)} codes. Only ${n} palette entries are needed.`}
      ]
    };
  });

  const sound=family('Sound size',[
    {name:'Sampling rate',values:rates.map(rate=>rate+' kHz')},
    {name:'Bits per sample',values:depths.map(String)}
  ],(a,b)=>{
    const rate=rates[a],depth=depths[b],kbits=rate*2*depth;
    return {
      prompt:`A 2-second clip has 1 channel sampled at ${rate} kHz and ${depth} bits per sample. Use 1 kB = 1,000 bytes.\nCalculate the size of the packed, uncompressed sample data in kB.`,
      answer:kbits/8,unit:'kB',
      hint:'Count the samples in both seconds. Multiply by the bits per sample, then convert to bytes.',
      why:`${rate} kHz gives ${rate},000 samples per second. ${rate} × 2 × ${depth} = ${kbits} kilobits. ${kbits} ÷ 8 = ${kbits/8} kB.`,
      traps:[
        {value:kbits/16,label:'One second only',why:'That is the data for one second. The clip lasts two seconds.'},
        {value:kbits/4,label:'Two channels',why:'That would fit 2 channels at this sampling rate. The clip stores just 1 channel.'},
        {value:kbits,label:'Kilobits as kilobytes',why:`${kbits} counts kilobits. Each kilobyte holds eight kilobits.`}
      ]
    };
  });

  const compression=family('Run-length encoding',[
    {name:'Left strip',values:left},
    {name:'Right strip',values:right}
  ],(a,b)=>{
    const first=left[a],second=right[b],row=first+second;
    const merge=first.at(-1)===second[0];
    const groups=row.match(/(.)\1*/g),runs=groups.length;
    const pairs=groups.map(g=>g.length+g[0]).join(' ');
    const join=merge?`The ${second[0]} symbols at the join form one run.`:'The symbols differ at the join, so a new run starts.';
    return {
      prompt:`Join ${first} and ${second} into one row with no gap. Run-length encoding uses one byte for the count and one for the symbol.\nCalculate the size of the encoded row in bytes.`,
      answer:2*runs,unit:'bytes',
      hint:'Check the two symbols at the join. Start a new run only when the symbol changes.',
      why:`${join} ${row} becomes ${pairs}. ${runs} runs × 2 = ${2*runs} bytes.`,
      traps:[
        {value:runs,label:'Count runs only',why:'That counts runs. Each run needs both a count byte and a symbol byte.'},
        {value:2*(runs-1),label:'Count changes only',why:`There are ${runs-1} changes, but the first run starts before any change.`},
        merge?{value:2*(runs+1),label:'Split matching symbols',why:'The two strips meet on the same symbol. Their touching runs share one pair.'}:
          {value:2*(runs+1),label:'Add a separator',why:'That allows an extra pair for a separator. No symbol is inserted between the strips.'}
      ]
    };
  });
  return Object.freeze([bitmap,sound,compression]);
})();

;
'use strict';

// Version 1 is a recipe. Only two field indices and two different wrong
// integers are editable. Every receiver recomputes the question and key.
window.StudioCodes=(()=>{
  const tools=[...window.StudioBits,...window.StudioMedia];
  let bank;
  function useBank(topics){bank=topics;}
  const bounds=[[0,255],[-128,255],[0,127],[1,8192],[1,2304],[1,20]];
  const valid=(kind,a,b)=>Number.isInteger(kind)&&kind>=0&&kind<tools.length&&
    [a,b].every((n,i)=>Number.isInteger(n)&&n>=0&&n<tools[kind].fields[i].values.length);
  const valueOK=(kind,v)=>Number.isInteger(v)&&v>=bounds[kind][0]&&v<=bounds[kind][1];
  function code(kind,a,b,picks){
    if(!valid(kind,a,b)||!Array.isArray(picks)||picks.length!==2)return null;
    const [x,y]=picks;
    if(!valueOK(kind,x)||!valueOK(kind,y)||x===y||picks.includes(tools[kind].make(a,b).answer))return null;
    // Sorting makes a swapped pair the same question in Saved and Mistakes.
    const [min,max]=bounds[kind],base=max-min+1;
    const pair=(Math.min(x,y)-min)*base+Math.max(x,y)-min;
    return ['1',kind,a,b,pair].join('/');
  }
  function parse(id){
    if(typeof id!=='string'||id.length>55)return null;
    // A class reference is bound to one review decision. Its wording must
    // be fetched again from the approved collection before rendering.
    if(id.includes('@')){
      const [recipe,post]=id.split('@');
      if(!/^[0-9a-f]{32}$/.test(post)||recipe+'@'+post!==id)return null;
      const row=parse(recipe);
      return row?{...row,id,recipe,post}:null;
    }
    if(/^2\/\d{1,2}\/\d{1,2}\/[01]$/.test(id)&&bank){
      const [,skill,index,style]=id.split('/').map(Number);
      if(['2',skill,index,style].join('/')!==id)return null;
      const kind=Math.floor(skill/4);
      const original=bank[kind]?.skills?.[skill%4]?.items?.[index];
      if(!original)return null;
      const change=window.StudioRemix.make(bank,skill,index,style);
      if(!change)return null;
      return {id,kind,skill,index,style,item:{...original,...change,answer:original.answer,format:original.format,unit:original.unit}};
    }
    if(typeof id!=='string'||id.length>20||!/^1\/[0-5]\/\d{1,2}\/\d{1,2}\/\d{1,8}$/.test(id))return null;
    const [,kind,a,b,pair]=id.split('/').map(Number);
    if(!valid(kind,a,b))return null;
    const [min,max]=bounds[kind],base=max-min+1;
    const picks=[min+Math.floor(pair/base),min+pair%base];
    if(code(kind,a,b,picks)!==id)return null;
    return {kind,a,b,picks,id,item:tools[kind].make(a,b)};
  }
  function url(id){
    return parse(id)?'https://haoni0818.github.io/cs-learning-platform/#studio/try/'+id:null;
  }
  function options(row,offset=0){
    const {picks:[x,y],kind,a,b,item:{answer}}=row;
    const values=(x+y+a)%2?[y,x]:[x,y];
    values.splice(Math.abs(5*kind+7*a+11*b+x+2*y+6000+offset)%3,0,answer);
    return values;
  }

  return Object.freeze({tools,bounds,code,parse,url,options,valid,valueOK,useBank});
})();

;
'use strict';

// Authored questions and attempts are independent. Both use the same public
// codes as shared links, without any author, answer text or receiver details.
window.StudioLog = (() => {
  const mineLimit = 24, playLimit = 64;
  const map = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const own = (v,k) => map(v) && Object.hasOwn(v,k) ? v[k] : undefined;
  const day = value => Number.isSafeInteger(value) && value >= 0 && value < 3000000;
  const rating = value => Number.isInteger(value) && value >= 1 && value <= 5;
  const valid = id => typeof id === 'string' && !!window.StudioCodes?.parse(id);

  function list(state) {
    const raw = own(state,'studio'), mine = [], plays = [];
    const created = own(raw,'mine'), attempts = own(raw,'plays');
    if (Array.isArray(created)) {
      for (const id of created) {
        if (!mine.includes(id) && valid(id)) mine.push(id);
        if (mine.length === mineLimit) break;
      }
    }
    if (Array.isArray(attempts)) {
      const seen = new Set();
      for (const row of attempts) {
        const id = own(row,'id'), stamp = own(row,'day');
        const first = own(row,'first'), correct = own(row,'correct'), missed = own(row,'missed');
        if (seen.has(id) || !day(stamp) || typeof first !== 'boolean' || typeof correct !== 'boolean' ||
            typeof missed !== 'boolean' || !valid(id)) continue;
        const attempt = {id,day:stamp,first,correct,missed:missed || !first || !correct};
        const stars = own(row,'stars');
        if (rating(stars)) attempt.stars = stars;
        plays.push(attempt);
        seen.add(id);
        if (plays.length === playLimit) break;
      }
    }
    return {mine,plays};
  }

  function update(state,action,code,value,today,save) {
    if (!map(state) || typeof save !== 'function' || !day(today) || !valid(code)) return false;
    const data = list(state), {mine,plays} = data;
    if (action === 'keep') {
      if (mine.includes(code)) return true;
      if (mine.length === mineLimit) return false;
      mine.unshift(code);
    } else if (action === 'remove') {
      const index = mine.indexOf(code);
      if (index < 0) return false;
      mine.splice(index,1);
    } else if (action === 'rate') {
      // Clarity belongs to the completed attempt. Editing it must not
      // move the question in history or change the day it was answered.
      const attempt = plays.find(row => row.id === code);
      if (!attempt || attempt.day > today || !rating(value)) return false;
      if (attempt.stars === value) return true;
      attempt.stars = value;
    } else if (action === 'play') {
      const correct = value;
      if (typeof correct !== 'boolean') return false;
      const index = plays.findIndex(r => r.id === code);
      const old = plays[index];
      if (old && old.day > today) return false;
      if (old) plays.splice(index,1);
      if (plays.length === playLimit) {
        // Prefer replacing the oldest successful attempt. If all of them
        // still need work, remove the oldest to keep the current result.
        let victim = plays.length-1;
        while (victim >= 0 && !plays[victim].correct) victim--;
        plays.splice(victim < 0 ? plays.length-1 : victim,1);
      }
      const attempt = {id:code,day:today,first:old?.first ?? correct,correct,missed:!correct || old?.missed===true};
      if (old?.stars !== undefined) attempt.stars = old.stars;
      plays.unshift(attempt);
    } else return false;
    const previous = own(state,'studio');
    if (mine.length || plays.length) state.studio = data;
    else delete state.studio;
    try { if (save() === true) return true; } catch {}
    if (previous === undefined) delete state.studio;
    else state.studio = previous;
    return false;
  }

  return Object.freeze({mineLimit,playLimit,valid,list,update});
})();

;
'use strict';

window.StudioDrafts=(()=>{
  const {tools,valid,valueOK}=window.StudioCodes;
  const defaults=[[1,11],[7,3],[4,1],[0,0],[0,0],[0,0]];
  function draft(input){
    if(!input||typeof input!=='object'||Array.isArray(input))return null;
    const {kind,a,b,picks,step}=input;
    if(!valid(kind,a,b)||![0,1,2].includes(step)||!Array.isArray(picks)||picks.length>2)return null;
    const answer=tools[kind].make(a,b).answer;
    for(const n of picks)if(!valueOK(kind,n)||n===answer)return null;
    if(new Set(picks).size!==picks.length||step===2&&picks.length!==2)return null;
    return {kind,a,b,picks:[...picks],step};
  }

  // Preserve a separate in-progress design per topic in this tab. Drafts
  // never consume the first-login choice to copy a local profile.
  const memory=new Map();
  function drafts(profile){
    const key=kind=>'cs-studio-v1/'+profile+'/'+kind;
    function read(kind){
      let data=memory.get(key(kind));
      if(data===undefined)try{data=JSON.parse(sessionStorage.getItem(key(kind)));}catch{}
      return data?.kind===kind?draft(data):null;
    }
    function write(item){
      const value=draft(item);
      if(!value)return false;
      memory.set(key(value.kind),value);
      try{sessionStorage.setItem(key(value.kind),JSON.stringify(value));return true;}catch{return false;}
    }
    function drop(kind){
      memory.set(key(kind),null);
      try{sessionStorage.removeItem(key(kind));}catch{}
    }
    return {read,write,drop};
  }
  function fresh(kind){
    const [a,b]=defaults[kind];
    return {kind,a,b,step:0,picks:[]};
  }
  return Object.freeze({drafts,fresh});
})();

;
'use strict';

window.StudioEditor=(()=>{
  const codes=window.StudioCodes;
  const format=(item,n)=>String(n).replace('-','−')+(item.unit?' '+item.unit:'');
  const blank=n=>n<0?'−'+Math.abs(n):String(n);
  const line=(item,value)=>item.traps.find(t=>t.value===value);
  function design(host,d,api){
    const {add,button,drafts,open,save,state,persistent,day,done}=api;
    const family=codes.tools[d.kind];
    const bar=add(host,'div','case-bar');
    const back=button(bar,'exit','',()=>{
      if(d.step===0)return api.returnRound?api.exit():open();
      d.step--;draw();
    });
    add(bar,'strong','','Question Studio');
    const menu=button(bar,'studio-leave','Exit',()=>open());
    const progress=add(host,'div','case-progress');
    for(let i=0;i<3;i++)add(progress,'i','');
    const body=add(host,'div','case-stage');
    const warning=add(host,'p','studio-warning');
    warning.setAttribute('role','status');
    function store(){
      warning.textContent=drafts.write(d)?'':'Draft kept in memory only. Reloading will lose your edits.';
    }
    function forward(){d.step++;draw();}
    function draw(){
      store();
      body.replaceChildren();body.dataset.step=d.step;
      back.textContent=d.step?'‹ Back':api.returnRound?'‹ Results':'‹ Studio';menu.hidden=!d.step;
      [...progress.children].forEach((el,i)=>el.classList.toggle('lit',i<d.step));
      const title=['Set the question','Pick two wrong answers','Try your question'][d.step];
      add(body,'span','eyebrow',(d.step+1)+' of 3 · '+family.name);
      const heading=add(body,'h2','case-prompt',title);
      if(d.step===0)setup();
      else if(d.step===1)traps();
      else preview();
      heading.tabIndex=-1;heading.focus({preventScroll:true});
      if(window.scrollY>host.offsetTop)host.scrollIntoView({block:'start',behavior:'instant'});
    }

    function setup(){
      const scene=add(body,'div','studio-paper');
      const parts=add(scene,'div','studio-parts');
      parts.setAttribute('aria-hidden','true');
      const prompt=add(scene,'p','');
      prompt.setAttribute('aria-live','polite');
      const fields=add(body,'div','studio-fields');
      function render(){
        const values=family.fields.map((field,i)=>field.values[i?d.b:d.a]);
        parts.replaceChildren();
        if(d.kind===5){
          for(const strip of values){
            const group=add(parts,'span','studio-strip');
            for(const ch of strip)add(group,'b','strip-'+ch,ch);
          }
        }else{
          if(d.kind===2&&d.b===1)values[0]=values[0].toLowerCase();
          if(d.kind===3)values[1]+=' colours';
          if(d.kind===4)values[1]+=' bits';
          for(const text of values)add(parts,'span','studio-value',text);
        }
        prompt.textContent=family.make(d.a,d.b).prompt;
        window.ExamLayout?.preview(prompt);
      }
      family.fields.forEach(({name,values},i)=>{
        const key=i?'b':'a';
        const field=add(fields,'label','');
        add(field,'span','',name);
        const pick=add(field,'select','');
        values.forEach((value,index)=>{
          const opt=add(pick,'option','',value);
          opt.value=index;opt.selected=index===d[key];
        });
        pick.onchange=()=>{
          if(d[key]===pick.selectedIndex||pick.selectedIndex<0)return;
          d[key]=pick.selectedIndex;d.picks=[];render();store();
          note.textContent='Pick new wrong answers for this version.';
        };
      });
      const note=add(body,'p','studio-help',d.picks.length?
        'Changing either value resets the wrong answers. Shared links stay the same.':
        'Choose your values. The correct answer is calculated for you.');
      render();
      button(body,'primary','Design answers',forward);
    }
    function traps(){
      const item=family.make(d.a,d.b);
      const key=add(body,'div','studio-key');
      add(key,'span','','Correct answer');add(key,'strong','',format(item,item.answer));
      const reveal=add(body,'details','studio-reason');
      add(reveal,'summary','','Check the working');
      const prompt=add(reveal,'p','',item.prompt);
      window.ExamLayout?.preview(prompt);
      add(reveal,'p','',item.why);
      const list=add(body,'div','studio-traps');
      const [min,max]=codes.bounds[d.kind];
      const other=add(body,'form','studio-custom');
      const label=add(other,'label','');
      add(label,'span','','Or write your own');
      const input=add(label,'input','');
      input.type='text';input.maxLength=6;input.autocomplete='off';input.spellcheck=false;
      input.inputMode=min<0?'text':'numeric';input.placeholder=blank(min)+' to '+max;
      const include=add(other,'button','secondary','Add');
      include.type='submit';
      const message=add(body,'p','studio-message');
      message.setAttribute('role','status');
      const next=button(body,'primary','Try my question',forward);
      const buttons=new Map();
      function redraw(status){
        for(const [n,entry] of buttons)entry.setAttribute('aria-pressed',d.picks.includes(n));
        const left=2-d.picks.length;
        message.textContent=status||(left?'Choose '+left+' more.':'Both choices are distinct. Ready to try.');
        message.classList.toggle('error',!!status);
        next.disabled=!!left;
      }
      function option(value,text,custom){
        const b=button(list,'studio-trap','',()=>{
          if(d.picks.includes(value)){
            d.picks=d.picks.filter(v=>v!==value);
            if(custom){b.remove();buttons.delete(value);input.focus({preventScroll:true});}
          }else if(d.picks.length===2)return redraw('Unselect a value before adding another.');
          else d.picks.push(value);
          store();redraw();
        });
        buttons.set(value,b);
        const box=add(b,'i','studio-box');box.setAttribute('aria-hidden','true');
        const mark=document.createElementNS('http://www.w3.org/2000/svg','svg');
        const path=document.createElementNS(mark.namespaceURI,'path');
        mark.setAttribute('viewBox','0 0 24 24');
        path.setAttribute('d','M4 12L9 17 20 7');mark.append(path);box.append(mark);
        add(b,'span','',text);add(b,'strong','',format(item,value));
      }
      for(const trap of item.traps)option(trap.value,trap.label,false);
      for(const value of d.picks)if(!line(item,value))option(value,'Your value',true);
      other.onsubmit=e=>{
        e.preventDefault();
        const raw=input.value.trim().replace('−','-'),n=Number(raw);
        if(!/^-?\d{1,4}$/.test(raw)||n<min||n>max)return redraw('Use a whole number from '+blank(min)+' to '+max+'.');
        if(n===item.answer)return redraw('That is the correct answer. Pick a different number.');
        if(d.picks.includes(n))return redraw('That value is already selected.');
        if(d.picks.length===2)return redraw('Unselect a value before adding another.');
        if(!buttons.has(n))option(n,'Your value',true);
        d.picks.push(n);store();input.value='';redraw();buttons.get(n).focus({preventScroll:true});
      };
      redraw();
    }
    function preview(){
      const id=codes.code(d.kind,d.a,d.b,d.picks),row=codes.parse(id);
      const {item}=row;
      const values=codes.options(row);
      const question=add(body,'p','studio-preview',item.prompt);
      window.ExamLayout?.preview(question);
      const shelf=window.StudioLog.list(state).mine;
      if(!shelf.includes(id)&&shelf.length===window.StudioLog.mineLimit){
        add(body,'p','studio-warning','My questions is full. Remove a saved design to make room. Your draft stays in this tab.');
        button(body,'primary','Manage my questions',()=>open('#studio/mine'));
        return;
      }
      window.CasePractice.choose(body,{question:'Which answer is correct?',choices:values.map(n=>format(item,n)),kind:'reasons',
        cta:persistent?'Check and keep':'Check answer',submit:index=>{
          if(values[index]!==item.answer){
            question.nextElementSibling.remove();
            const tip=add(body,'div','case-solution');
            add(tip,'strong','','Check your working');
            add(tip,'p','',line(item,values[index])?.why??item.hint);
            button(body,'primary','Try again',draw).focus({preventScroll:true});
            return true;
          }
          if(!window.StudioLog.update(state,'keep',id,undefined,day(),save))return false;
          drafts.drop(d.kind);done(id);return true;
        }});
      add(body,'p','studio-help',persistent?'Solve it to save a copy in My questions. Only you can see this test.':
        'Practice only. This profile cannot keep a copy.');
    }
    draw();
  }
  return Object.freeze({design,format,line});
})();

;
'use strict';

window.StudioRound=(()=>{
  // Only the completed round can identify the question seen. A recent item
  // or a freshly generated variant might belong to a different attempt.
  function items(topics,session){
    if(!Array.isArray(topics)||!session||session.cards||session.homework||session.custom)return [];
    const {ids,results,history,variants,slot}=session;
    if(slot!==undefined&&!/^(?:daily|extra|focus|scheduled|review|skills-[0-5])$/.test(slot))return [];
    if(!Array.isArray(ids)||!Array.isArray(results)||!ids.length||ids.length>5||
       ids.length!==results.length||session.pos!==undefined&&session.pos!==ids.length)return [];
    const rows=[];
    ids.forEach((skill,pos)=>{
      const correct=results[pos];
      if(!Number.isInteger(skill)||skill<0||skill>=24||typeof correct!=='boolean')return;
      const entry=Array.isArray(history)?history[pos]:undefined;
      const fixed=variants&&Object.hasOwn(variants,skill)?variants[skill]:undefined;
      if(entry!==undefined&&(!entry||entry.id!==skill||entry.correct!==correct||
         fixed!==undefined&&fixed!==entry.index))return;
      if(entry===undefined&&ids.indexOf(skill)!==ids.lastIndexOf(skill))return;
      const index=entry===undefined?fixed:entry.index;
      const unit=topics[Math.floor(skill/4)]?.skills?.[skill%4];
      if(!Number.isInteger(index)||index<0||!Array.isArray(unit?.items)||index>=unit.items.length)return;
      const prompt=unit.items[index]?.prompt;
      if(typeof prompt!=='string'||!prompt.trim()||typeof unit.name!=='string'||!unit.name.trim())return;
      rows.push({skill,index,prompt,topic:unit.name,correct});
    });
    return rows;
  }
  function add(host,tag,name,text){
    const node=document.createElement(tag);
    if(name)node.className='studio-round-'+name;
    if(text!==undefined)node.textContent=text;
    host.append(node);
    return node;
  }
  function mount(host,rows,{edit,create}){
    const root=add(host,'details');
    root.className='studio-round';
    add(root,'summary','',rows.length?'Improve or create a question':'Create a question');
    const body=add(root,'div','body');
    let selected=rows.find(row=>!row.correct)||rows[0];
    if(selected){
      const prompt=document.createElement('p');
      prompt.className='studio-round-prompt';
      prompt.setAttribute('aria-live','polite');
      function showPrompt(text){
        if(window.ExamLayout)window.ExamLayout.render(prompt,text);
        else prompt.textContent=text;
      }
      showPrompt(selected.prompt);
      if(rows.length>1){
        const pick=add(body,'select','select');
        pick.setAttribute('aria-label','Question from this round');
        rows.forEach((row,i)=>{
          const option=add(pick,'option','',row.topic+(row.correct?'':' · Missed'));
          option.value=String(i);
          option.selected=row===selected;
        });
        pick.onchange=()=>{
          const row=rows[pick.selectedIndex];
          if(!row)return;
          selected=row;showPrompt(row.prompt);
        };
      }
      body.append(prompt);
    }
    const actions=add(body,'div','actions');
    if(selected){
      const improve=add(actions,'button','edit','Improve this question');
      improve.type='button';
      improve.onclick=()=>edit(selected);
    }
    const own=add(actions,'button','create','Create my own');
    own.type='button';
    own.onclick=()=>selected?create(selected):create();
    return root;
  }
  return Object.freeze({items,mount});
})();

;
'use strict';

// Match each original template in full. A change to the task or a unit
// must be reviewed before the new question is eligible for these rewrites.
// Only source givens are inserted. Both styles retain the original key.
window.StudioRemix=(()=>{
  const versions=[
    // Number systems
    [/^How many more bytes are in (\d+) KiB than in \1 kB\?$/,
      'Calculate the difference, in bytes, between $1 KiB and $1 kB.',
      'Two files have sizes of $1 KiB and $1 kB.\nCalculate how many more bytes the first file contains.',
      'Find the difference in bytes for one unit of each kind.\nMultiply that difference by the number of units.'],
    [/^Write denary (\d+) as an unsigned 8-bit binary number\. Include any leading zeros\.$/,
      'Convert the denary integer $1 to unsigned 8-bit binary.',
      'An unsigned integer is stored using 8 bits.\nGive the binary representation of the denary integer $1.',
      'Start at the largest place value that fits in one byte.\nWork left to right, halving the place value each time.'],
    [/^Convert the binary byte ([01]{8}) to exactly two hexadecimal digits\.$/,
      'Convert the positive binary integer $1 into two hexadecimal digits.',
      'Convert the following unsigned binary integer into hexadecimal. Give two digits.\n$1',
      'Split the byte into two equal groups.\nConvert each group to one hex digit, starting on the left.'],
    [/^A display uses 8421 binary coded decimal \(BCD\)\. Encode denary (\d{2}) in 8 bits\.$/,
      'Convert the denary number $1 to 8-bit Binary Coded Decimal (8421 BCD).',
      'A display uses 8421 Binary Coded Decimal (BCD).\nGive the 8-bit representation of the denary number $1.',
      'Separate the tens from the units.\nEncode each digit in four bits and put the tens first.'],

    // Signed integers
    [/^Represent denary (-\d+) in 8-bit one's complement\.$/,
      'Convert the denary integer $1 into 8-bit one’s complement.',
      'An integer is stored using 8-bit one’s complement.\nGive the binary representation of the denary integer $1.',
      'Write the positive magnitude as an eight-bit number.\nFlip each bit, including any leading zeros.'],
    [/^Represent denary (-\d+) in 8-bit two's complement\.$/,
      'Convert the denary integer $1 into 8-bit two’s complement.',
      'An integer is stored using 8-bit two’s complement.\nGive the binary representation of the denary integer $1.',
      'Write the positive magnitude in eight bits and flip every bit.\nAdd one, keeping the result to eight bits.'],
    [/^An 8-bit two's complement register holds ([01]{8})\. State its signed denary value\.$/,
      'Convert the 8-bit two’s complement integer $1 into denary.',
      'A register contains the following 8-bit two’s complement integer.\n$1\nConvert this integer into denary.',
      'Give the leftmost bit a negative weight.\nAdd the positive weights of the other bits that are set.'],
    [/^An 8-bit two's complement adder adds (\+\d+) and (\+\d+) and keeps the low 8 bits\. What signed denary value is stored\?$/,
      'Add $1 and $2 using 8-bit two’s complement. Give the signed denary value of the least significant 8 bits.',
      'The denary integers $1 and $2 are added using 8-bit two’s complement.\nOnly the least significant 8 bits are stored.\nGive the signed denary value stored.',
      'Write the sum in binary and keep its rightmost byte.\nRead the leading bit of that byte with a negative weight.'],

    // Character encoding
    [/^Capital ([A-Z]) has ASCII code (\d+) in denary\. Capital letters have consecutive codes in alphabetical order\. Write the 7-bit ASCII code for capital ([A-Z])\.$/,
      'The ASCII code for $1 is denary $2. Capital letters have consecutive codes in alphabetical order. Give the 7-bit ASCII code for $3.',
      'Capital letters have consecutive ASCII codes in alphabetical order.\nThe code for $1 is denary $2.\nGive the code for $3 as a 7-bit binary number.',
      'Count the moves from the first capital letter to the second.\nAdd the moves to the given code, then convert it to binary.'],
    [/^Lowercase a has ASCII code 97 in denary\. Lowercase letters have consecutive codes in alphabetical order\. Which lowercase letter has denary ASCII code (\d+)\?$/,
      'The ASCII code for a is denary 97. Lower-case letters have consecutive codes in alphabetical order. Identify the letter with denary code $1.',
      'Lower-case letters have consecutive ASCII codes in alphabetical order.\nThe code for a is denary 97.\nIdentify the letter with denary code $1.',
      'Subtract the starting code from the target code.\nMove that many letters forward from lowercase a.'],
    [/^A UTF-8 label contains only (\d+) ASCII letters \(1 byte each\) and (\d+) Chinese (characters?) \(3 bytes each\)\. How many bytes does it use\?$/,
      'Calculate the size in bytes of a UTF-8 label containing only $1 ASCII letters at 1 byte each and $2 Chinese $3 at 3 bytes each.',
      'A UTF-8 label contains only the following characters.\n$1 ASCII letters at 1 byte each\n$2 Chinese $3 at 3 bytes each\nCalculate the size of the label in bytes.',
      'Multiply each group’s character count by its bytes per character.\nAdd the two byte totals.'],
    [/^Pack (\d+) 7-bit ASCII codes together\. Only the last byte may have unused bits\. How many whole bytes are needed\?$/,
      'A file contains $1 packed 7-bit ASCII codes. Only the last byte may contain unused bits. Calculate the file size in bytes.',
      'A file contains $1 ASCII codes of 7 bits each.\nThe codes are stored without gaps. Only the final byte may contain unused bits.\nCalculate the file size in bytes.',
      'Find the total bit count before padding.\nDivide by eight and round up if any bits remain.'],

    // Images
    [/^A bitmap uses (\d+) colours\. What is the minimum fixed colour depth\?$/,
      'State the minimum colour depth in bits per pixel for a bitmap with $1 colours.',
      'A bitmap uses $1 colours. Each pixel uses the same number of bits.\nCalculate the minimum number of bits needed to store one pixel.',
      'Start with one bit and double the number of codes for each extra bit.\nStop as soon as every colour has its own code.'],
    [/^A vector file has a header of (\d+) bytes and (\d+) circles\. Each circle stores x, y and radius \((\d+) B each\) and a 3-byte RGB fill\. How many bytes does the file use\?$/,
      'A vector file has a $1-byte header and $2 circles. Each circle stores x, y and radius ($3 B each) and a 3-byte RGB fill. Calculate the file size in bytes.',
      'A vector file contains a $1-byte header and $2 circles.\nFor each circle, x, y and radius each use $3 B. The RGB fill uses 3 bytes per circle.\nCalculate the total file size in bytes.',
      'Add the three number fields and the fill to size one circle.\nMultiply by the circle count and add the header once.'],
    [/^An uncompressed icon is 8 × (\d+) pixels at (\d+) (bits?) per pixel\. The header takes (\d+) bytes\. Find the file size in bytes, assuming no padding\.$/,
      'An uncompressed 8 × $1 pixel icon uses $2 $3 per pixel and a $4-byte header. Calculate its file size in bytes without padding.',
      'An uncompressed icon measures 8 × $1 pixels.\nEach pixel uses $2 $3. The file has a $4-byte header and no padding.\nCalculate the file size in bytes.',
      'Multiply the pixel count by the bits per pixel.\nConvert the result to bytes before adding the header.'],
    [/^A file of (\d+) bytes contains only a header of (\d+) bytes and an uncompressed icon measuring 8 × (\d+) pixels\. Find its fixed colour depth, assuming no padding\.$/,
      'A $1-byte file contains only a $2-byte header and an uncompressed 8 × $3 pixel icon. There is no padding. Calculate the colour depth in bits per pixel.',
      'The file size of a bitmap is $1 bytes.\nThe file contains only a $2-byte header and an 8 × $3 pixel icon. There is no compression or padding.\nCalculate the colour depth in bits per pixel.',
      'Subtract the header and convert the remaining bytes to bits.\nDivide by the total number of pixels.'],

    // Sound
    [/^Each sound sample uses (\d+) bits\. How many amplitude levels are possible\?$/,
      'Calculate the number of amplitude levels that a $1-bit sound sample can represent.',
      'Each sample of a sound uses $1 bits.\nCalculate the number of different amplitude levels that can be represented.',
      'Count the possible bit patterns, including all zeros.\nEach pattern represents one amplitude level.'],
    [/^A recorder has two channels, left and right\. It samples each at (\d+) kHz for (\d+) ms\. How many samples are on the left channel\?$/,
      'A recorder samples each of two channels at $1 kHz for $2 ms. Calculate the number of samples taken on the left channel.',
      'A sound recording has two channels, left and right.\nThe sampling rate for each channel is $1 kHz. The duration is $2 ms.\nCalculate the number of samples taken on the left channel.',
      'Express the rate as samples per millisecond on one channel.\nMultiply by the number of milliseconds.'],
    [/^A sound clip lasts (\d+) ms and has two channels\. Each channel is sampled at (\d+) kHz \(\2 samples per ms\) using (\d+) bits per sample\. How many bytes of uncompressed audio are needed for both channels in total\?$/,
      'A $1 ms recording has two channels sampled at $2 kHz ($2 samples per ms) per channel and $3 bits per sample. Calculate the uncompressed size of both channels in bytes.',
      'A recording lasts $1 ms and has two channels.\nEach channel is sampled at $2 kHz ($2 samples per ms). The sampling resolution is $3 bits per sample.\nCalculate the total size of the uncompressed data for both channels in bytes.',
      'Find the sample count for one channel and double it.\nMultiply by bits per sample, then convert the total to bytes.'],
    [/^A recording has one channel and contains (\d+) kB of uncompressed audio at (\d+) kHz and (\d+) bits per sample\. How long is it in seconds\? Use 1 kB = 1000 bytes\.$/,
      'A recording has one channel with $1 kB of uncompressed audio at $2 kHz and $3 bits per sample. Use 1 kB = 1000 bytes. Calculate the duration in seconds.',
      'A recording has one channel containing $1 kB of uncompressed sound data.\nThe sampling rate is $2 kHz and the sampling resolution is $3 bits. Use 1 kB = 1000 bytes.\nCalculate the duration of the recording in seconds.',
      'Find the number of bytes recorded in one second at this rate.\nDivide the total bytes by the bytes per second.'],
    [/^Encode the row ([BW]+) using run-length encoding\. Each run stores a 1-byte count and a 1-byte colour\. How many bytes are needed\?$/,
      'The row $1 is compressed using run-length encoding. Each run stores a 1-byte count and a 1-byte colour. Calculate the size in bytes.',
      'The following row of pixels is compressed using run-length encoding.\n$1\nEach run stores a 1-byte count and a 1-byte colour.\nCalculate the size of the compressed row in bytes.',
      'Mark a boundary wherever the colour changes.\nCount the runs and include both fields for every run.'],
    [/^A row has (\d+) identical pixels\. One RLE byte stores a colour and a count from 1 to 15\. What is the minimum size in bytes\?$/,
      'A row contains $1 identical pixels. Each byte stores a colour and a count from 1 to 15. Calculate the minimum size of the encoded row in bytes.',
      'A row contains $1 identical pixels.\nRun-length encoding stores the colour and a count from 1 to 15 in each byte.\nCalculate the minimum number of bytes required.',
      'Fill each run to the maximum count when possible.\nAllow one more byte if any pixels remain.'],
    [/^A word of (\d+) bytes occurs (\d+) times\. Replace each occurrence with a 1-byte code\. Store the word and its code once in a dictionary\. How many bytes are saved\?$/,
      'A $1-byte word occurs $2 times. A 1-byte code replaces each occurrence. The dictionary stores the word and its code once. Calculate the number of bytes saved.',
      'A word of $1 bytes occurs $2 times in a file.\nEach occurrence is replaced by a 1-byte code. The dictionary contains one copy of the word and its code.\nCalculate the total saving in bytes.',
      'Compare the original word copies with their replacement codes.\nDeduct the cost of the single dictionary entry from the saving.'],
    [/^Compression reduces a file from (\d+) bytes to (\d+) bytes\. What percentage of the original size is saved\?$/,
      'A file of $1 bytes is compressed to $2 bytes. Calculate the percentage reduction in file size.',
      'Before compression a file contains $1 bytes.\nAfter compression it contains $2 bytes.\nCalculate the percentage reduction in file size.',
      'Subtract the compressed size from the original size.\nDivide the saving by the original size and express it as a percentage.']
  ];

  function make(topics,skill,index,style){
    if(!Array.isArray(topics)||!Number.isInteger(skill)||skill<0||skill>=versions.length||
       !Number.isInteger(index)||index<0||index>=(skill===0||skill===16?9:16)||
       (style!==0&&style!==1))return null;
    const items=topics[Math.floor(skill/4)]?.skills?.[skill%4]?.items;
    const source=Array.isArray(items)&&items[index];
    if(!source||![source.prompt,source.hint,source.answer,source.explanation,source.unit].every(
      text=>typeof text==='string'&&text.trim()))return null;
    const [pattern,short,steps,guide]=versions[skill];
    if(!pattern.test(source.prompt))return null;
    const prompt=source.prompt.replace(pattern,style===0?short:steps);
    return {prompt,hint:style===0?source.hint:guide,answer:source.answer,
      explanation:source.explanation,unit:source.unit};
  }
  return Object.freeze({make});
})();

;
'use strict';

window.StudioRemixView=(()=>{
  function heading(panel,api,title,back){
    const {add,button,exit,topics,skill,index}=api;
    const bar=add(panel,'div','case-bar remix-bar');
    button(bar,'exit',back,exit);
    add(bar,'strong','',title);
    const unit=topics[Math.floor(skill/4)]?.skills?.[skill%4];
    const original=unit?.items?.[index];
    if(!original){
      add(panel,'p','remix-note','This question is unavailable. Please choose another question.');
      return;
    }
    add(panel,'div','eyebrow remix-topic',unit.name);
    return original;
  }

  // Catch missing givens, not meaning. The author and teacher still need to
  // check that the wording asks the same question with the same answer.
  function givens(skill,base,text){
    if(skill===17||skill===18||skill===19){
      const channels=skill===19?'one':'two';
      const count=skill===19?'1':'2';
      const explicit=new RegExp('\\b(?:'+channels+'|'+count+')[ -]+channels?\\b','i');
      if(!explicit.test(text))return 'State the channel count explicitly ('+channels+' channel'+(skill===19?'':'s')+').';
      text=text.replace(explicit,'');
    }
    const values=s=>(s.replace(/\u2212/g,'-').match(/[+-]?\d+/g)||[]).sort().join(' ');
    if(values(base)!==values(text))return 'Keep the original numbers and signs. Write each value in digits.';
    if(skill===0&&(!/KiB\b/.test(text)||!/kB\b/.test(text)))return 'Keep both units, KiB and kB.';
    if(skill===20&&base.match(/\b[BW]+\b/)?.[0]!==text.match(/\b[BW]+\b/)?.[0])return 'Keep the original row of B and W pixels.';
    if(skill===8&&base.match(/\b[A-Z]\b/g)?.some(c=>!text.match(/\b[A-Z]\b/g)?.includes(c)))
      return 'Include both original capital letters.';
    return '';
  }

  // Keep private wording in this editor. The regular remix preview can save
  // a design, so the author checks custom wording in place instead.
  function suggestion(panel,api,original,getStyle,automatic){
    const {add,button,terms,suggest,skill,index,initialWording,viewSubmissions}=api;
    const section=add(panel,'details','remix-suggestion');
    add(section,'summary','','Suggest my own wording');
    const form=add(section,'form','');
    form.autocomplete='off';
    const editor=add(form,'div','remix-editor');
    const label=add(editor,'label','remix-label');
    add(label,'span','',api.cloud?.previewStudent?'Rewrite the question for practice':'Rewrite the question for your teacher');
    const input=add(label,'textarea','');
    input.rows=5;
    input.maxLength=360;
    input.autocomplete='off';
    input.spellcheck=false;
    const base=original.prompt.replace(/\s+/g,' ').trim();
    const prior=typeof initialWording==='string'?initialWording.trim():'';
    input.value=prior||base;
    const range=add(editor,'small','remix-range');
    add(editor,'p','remix-note','Keep all numbers, units and conditions in the question. Leave out names, account codes, links and contact details.');
    const preview=add(form,'section','remix-proof');
    preview.hidden=true;
    const status=add(form,'p','remix-status');
    status.setAttribute('role','status');
    let sending=false,reviewed=null;
    const showEditor=()=>{
      reviewed=null;
      preview.hidden=true;
      preview.replaceChildren();
      editor.hidden=false;
      status.textContent='';
    };
    section.ontoggle=()=>{
      automatic.hidden=section.open;
      if(!section.open&&reviewed&&!sending)showEditor();
    };
    if(prior)section.open=automatic.hidden=true;
    input.oninput=()=>{
      range.textContent=input.value.length+' / 360';
      if(!sending)showEditor();
    };
    input.oninput();
    const comparable=s=>s.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]+/g,'');
    function issue(text,style){
      if(text.length<12||text.length>360)return 'Use 12 to 360 characters.';
      if(text!==text.trim()||/[\r\n]/.test(text)||!/[a-z]/i.test(text))
        return 'Use one line with letters and no spaces at either end.';
      if(comparable(text)===comparable(base))return 'Change the wording of the original question.';
      if(prior&&comparable(text)===comparable(prior))return 'Revise your previous wording before sending it again.';
      const recipe='2/'+skill+'/'+index+'/'+style;
      if(!window.ClassCloud?.validProposal?.(recipe,text))
        return 'Check the wording. Remove personal details, account codes and links.';
      return givens(skill,base,text);
    }
    function editAgain(message=''){
      showEditor();
      status.textContent=message;
      input.focus();
    }
    button(editor,'primary','Preview wording',()=>{
      if(sending||!section.open||!form.isConnected)return;
      const text=input.value,style=getStyle();
      const message=issue(text,style);
      if(message)return editAgain(message);
      const version=window.StudioRemix.make(api.topics,skill,index,style);
      if(!version)return editAgain('This question is unavailable. Choose another question.');
      showEditor();
      editor.hidden=true;preview.hidden=false;
      const card=add(preview,'div','remix-revised');
      const title=add(card,'strong','','Classmate preview');
      title.tabIndex=-1;
      terms(add(card,'p','remix-copy'),text);
      add(card,'strong','','Hint');
      terms(add(card,'p','remix-copy'),version.hint);
      const value=add(preview,'p','remix-key','Original answer · '+original.answer+' '+original.unit);
      window.ExamLayout?.answer(value,original);
      if(api.cloud?.previewStudent){
        add(preview,'p','remix-note','Test account · This wording stays in the editor. You can preview it here without sending it to your teacher.');
        button(preview,'lab-link','Edit wording',()=>editAgain());
        title.focus();
        return;
      }
      const confirm=add(preview,'label','remix-confirm');
      const box=add(confirm,'input','');
      box.type='checkbox';
      add(confirm,'span','','My question gives all the facts without the hint and still has this answer.');
      add(preview,'p','remix-note','This preview is private. Send it to your teacher for approval before classmates can see it.');
      const submit=add(preview,'button','primary','Send for teacher review');
      submit.type='submit';submit.disabled=true;
      const revise=button(preview,'lab-link','Edit wording',()=>{if(!sending)editAgain();});
      box.onchange=()=>{submit.disabled=sending||!box.checked;};
      reviewed={text,style,submit,revise,box};
      title.focus();
    });
    form.onsubmit=async event=>{
      event.preventDefault();
      if(sending||!reviewed||!section.open||!form.isConnected)return;
      const {text,style,submit,revise,box}=reviewed;
      if(text!==input.value||style!==getStyle())return editAgain('Preview your updated wording first.');
      if(!box.checked||submit.disabled)return;
      const message=issue(text,style);
      if(message)return editAgain(message);
      sending=submit.disabled=revise.disabled=box.disabled=true;
      status.textContent='Sending…';
      let sent=false;
      try{sent=await suggest(text,style);}catch{}
      if(!form.isConnected)return;
      if(sent===true||sent==='pending'||sent==='approved'){
        reviewed=null;
        editor.remove();preview.remove();
        status.classList.add('sent');
        status.textContent=sent==='pending'?'This wording is already waiting for teacher review.':
          sent==='approved'?'Your teacher has already approved this wording.':
          'Sent for teacher review. Classmates can only see approved questions.';
        if(typeof viewSubmissions==='function')button(form,'secondary','My questions',()=>viewSubmissions());
      }else{
        sending=submit.disabled=revise.disabled=box.disabled=false;
        status.textContent='Could not confirm delivery. Your wording is still here. Try again.';
      }
    };
  }

  function edit(panel,api){
    const {topics,skill,index,share,add,button,terms,suggest}=api;
    const original=heading(panel,api,'Improve a question','‹ Back');
    if(!original)return;
    const source=add(panel,'section','remix-source');
    add(source,'strong','','Original question');
    terms(add(source,'p','remix-copy'),original.prompt);
    const automatic=add(panel,'div','remix-auto');
    const picker=add(automatic,'div','remix-picker');
    picker.setAttribute('role','group');
    picker.setAttribute('aria-label','Question style');
    let style=api.style===1?1:0;
    const choices=['Concise','Step by step'].map((title,i)=>button(picker,'',title,()=>{
      style=i;render();
    }));
    const revised=add(automatic,'section','remix-revised');
    add(revised,'strong','','Your version');
    const text=add(revised,'p','remix-copy');
    text.setAttribute('aria-live','polite');
    const preview=button(automatic,'primary','Preview changes',()=>share(style));
    function render(){
      const item=window.StudioRemix.make(topics,skill,index,style);
      choices.forEach((choice,i)=>choice.setAttribute('aria-pressed',style===i));
      terms(text,item?.prompt||'This version is unavailable. Try the other style.');
      preview.disabled=!item?.prompt;
    }
    render();
    add(automatic,'p','remix-note','The answer stays the same. The original question stays in the bank.');
    if(typeof suggest==='function')suggestion(panel,api,original,()=>style,automatic);
  }

  function play(panel,api){
    const {topics,skill,index,style,add,terms,check,finish,preview,custom}=api;
    const original=heading(panel,api,preview?'Your preview':'Question remix',preview?'‹ Edit':'‹ Back');
    if(!original)return;
    const version=window.StudioRemix.make(topics,skill,index,style);
    if(!version?.prompt){
      add(panel,'p','remix-note','This version is unavailable. Please choose another question.');
      return;
    }
    const item={...original,...version,answer:original.answer,unit:original.unit,format:original.format};
    if(typeof custom==='string'&&custom.trim())item.prompt=custom.trim();
    terms(add(panel,'h2','case-prompt remix-copy'),item.prompt);
    const form=add(panel,'form','remix-answer');
    window.ExamLayout?.working(form,item);
    const field=add(form,'label','field');
    const input=add(field,'input','');
    input.setAttribute('aria-label','Your answer');
    input.placeholder='Your answer';
    input.maxLength=32;
    input.autocomplete='off';input.autocapitalize='off';input.spellcheck=false;
    input.setAttribute('autocorrect','off');
    if(original.format==='binary')window.ExamLayout?.input(input,original.answer.length);
    if(original.unit)add(field,'span','',original.unit);
    const error=add(form,'p','error');
    error.setAttribute('role','alert');
    input.oninput=()=>{error.textContent='';};
    const hint=add(form,'details','remix-hint');
    add(hint,'summary','','Hint');
    terms(add(hint,'p','remix-copy'),item.hint);
    const submit=add(form,'button','primary','Check answer');
    submit.type='submit';
    form.onsubmit=event=>{
      event.preventDefault();
      if(!form.isConnected||submit.disabled)return;
      const raw=input.value;
      let correct;
      try{correct=check(original,raw);}
      catch(e){error.textContent=e.message;input.focus();return;}
      submit.disabled=true;
      form.remove();
      const block=add(panel,'div','feedback '+(correct?'yes':'no'));
      block.setAttribute('role','status');
      if(correct){
        add(block,'strong','','Correct');
        terms(add(block,'p','remix-copy'),item.explanation);
      }else{
        const coach=window.RepairCoach;
        const answer=coach.normalise(original,raw);
        const code=coach.match(skill,index,answer);
        coach.feedback(block,{id:skill,index,item,answer,code},api);
      }
      finish(correct,item,raw,add(panel,'div','remix-finish'));
    };
  }

  return Object.freeze({edit,play});
})();

;
'use strict';

// A class item is always resolved against the teacher's current published
// collection. A bookmark or a copied URL alone never authorises a question.
window.StudioClass=(()=>{
  const codes=window.StudioCodes,log=window.StudioLog;
  const play=id=>'#studio/try/'+id;
  const validId=id=>typeof id==='string'&&/^[0-9a-f]{32}$/.test(id)&&id.length===32;
  function resolve(post){
    if(!post||!validId(post.id)||typeof post.recipe!=='string'||post.recipe.includes('@'))return null;
    const row=codes.parse(post.recipe+'@'+post.id);
    if(!row||typeof post.wording!=='string'||post.wording.length>360)return null;
    if(post.wording){
      if(row.skill===undefined||post.wording.length<12)return null;
      row.item.prompt=post.wording;
      row.custom=post.wording;
    }
    row.published=Date.parse(post.published)||0;
    return row;
  }
  function priority(state,posts,mine,skills=[]){
    const seen=new Set(log.list(state).plays.map(p=>p.id));
    const own=new Set(mine.map(p=>p.id));
    const choices=posts.map(resolve).filter(row=>row&&!own.has(row.post)&&!seen.has(row.id));
    // Give new rewrites a first reading. Relevant topics take precedence
    // within a group. There is no incentive to submit an easier question.
    const weight=row=>Number(row.skill!==undefined)*4+
      (skills.includes(row.skill)?2:Number(skills.some(s=>Math.floor(s/4)===row.kind)));
    return choices.sort((a,b)=>weight(b)-weight(a)||b.published-a.published||a.id.localeCompare(b.id));
  }
  async function suggest(host,state,open,skills=[]){
    const cloud=window.ClassCloud;
    if(!cloud?.code||cloud.g12)return;
    const slot=document.createElement('div');slot.className='studio-recommend';host.append(slot);
    try{
      const [posts,mine]=await Promise.all([cloud.classQuestions(),cloud.myProposals()]);
      if(!slot.isConnected)return;
      const row=priority(state,posts,mine,skills)[0];
      if(!row){slot.remove();return;}
      const link=document.createElement('button');link.type='button';link.dataset.recommend=row.post;
      const copy=document.createElement('span');
      copy.textContent=row.skill===undefined?'New from your class':'Rewritten by a classmate';
      const title=document.createElement('strong');
      title.textContent=(row.skill===undefined?codes.tools[row.kind].name:'Try the new wording')+' →';
      link.append(copy,title);link.onclick=()=>open(play(row.id));slot.append(link);
    }catch{slot.remove();}
  }
  async function request(host,row,{add,button,cloud,open}){
    const message=add(host,'p','studio-help');
    message.setAttribute('role','status');
    if(!cloud){
      message.textContent='Sign in with a class account to send a question for teacher review.';return;
    }
    if(cloud.previewStudent){
      message.textContent='Saved in My questions. Test accounts cannot send questions for teacher review.';
      return;
    }
    message.textContent='Checking review status…';
    try{
      const own=await cloud.myProposals();
      if(!message.isConnected)return;
      const existing=own.find(p=>p.recipe===row.id&&!p.custom&&['pending','approved'].includes(p.state));
      if(existing){
        if(existing.state==='approved'){
          message.textContent='Approved by your teacher.';
          share(host,row.id+'@'+existing.id,{add,button});return;
        }
        message.textContent='Waiting for teacher review. Only approved questions reach classmates.';return;
      }
      message.textContent='Only approved questions will appear for classmates. Your name and results stay private.';
      const send=button(host,'primary studio-send','Send for teacher review',async()=>{
        if(send.disabled)return;
        send.disabled=true;send.textContent='Sending…';
        try{
          await cloud.propose(row.id);
          send.remove();message.textContent='Sent for teacher review.';
        }catch{
          message.textContent='Could not confirm delivery. Reopen this question to check its status.';
          send.textContent='Check status';
          send.disabled=false;send.onclick=()=>open('#studio/mine/'+row.id);
        }
      });
    }catch{message.textContent='Could not check review status. Reopen this question when connected.';}
  }
  function share(host,id,{add,button}){
    const buttonCopy=button(host,'primary','Copy class link',async()=>{
      // Only the opaque ID is shared. The recipient signs in to get the
      // current approved version, including any teacher-reviewed wording.
      const row=codes.parse(id);
      if(!row?.post)return;
      const url='https://haoni0818.github.io/cs-learning-platform/#studio/class/'+row.post;
      try{await navigator.clipboard.writeText(url);buttonCopy.textContent='Link copied';}
      catch{
        field.value=url;field.hidden=false;field.focus();field.select();
      }
    });
    const field=add(host,'input','pick-link');
    field.hidden=true;field.readOnly=true;field.setAttribute('aria-label','Link for classmates');
  }
  function clarity(host,row,{add,state,save,day,cloud}){
    const record=log.list(state).plays.find(r=>r.id===row.id);
    if(!record)return;
    const box=add(host,'section','studio-rate');
    const question='How clear was the question?';
    add(box,'strong','',question);
    const levels=window.RoundRating.stars(box,question,rate,record.stars);
    for(const b of levels.buttons){b.removeAttribute('aria-haspopup');b.title=b.getAttribute('aria-label');}
    const privateRating=cloud?.previewStudent;
    const note=add(box,'small','',privateRating?'Ratings stay in your test profile.':
      row.post?'Your teacher sees the rating.':'Saved in your profile.');
    note.setAttribute('role','status');
    async function rate(n){
      if(!log.update(state,'rate',row.id,n,day(),save)){
        note.textContent='Could not save your rating. Please try again.';return;
      }
      levels.select(n);
      if(privateRating){
        note.textContent='Saved only in your test profile.';return;
      }
      note.textContent='Saved in your profile.';
      if(!row.post||!cloud)return;
      levels.buttons.forEach(b=>b.disabled=true);
      note.textContent='Sending your rating…';
      try{await cloud.vote(row.post,n);note.textContent='Rating sent to your teacher.';}
      catch{note.textContent='Saved in your profile. Tap a star to retry sending.';}
      finally{levels.buttons.forEach(b=>b.disabled=false);}
    }
  }
  return Object.freeze({resolve,priority,validId,suggest,request,clarity,share});
})();

;
'use strict';

window.StudioLibrary=(()=>{
  const topics=['Number systems','Signed integers','Character encoding','Images','Sound sampling','Compression'];
  const filtersByTopic=['Numbers','Signed values','Text codes','Images','Sound','Compression'];
  const labels={new:'New',retry:'To retry',correct:'Correct'};

  // Published questions are the only source of content. History supplies a
  // result for an exact recipe and approval, never a question on its own.
  function collect(state,posts,mine){
    const group=window.StudioClass;
    if(!Array.isArray(posts)||!Array.isArray(mine)||mine.some(p=>!group.validId(p?.id)))throw Error();
    const own=new Set(mine.map(p=>p.id)),published=new Map();
    for(const post of posts){
      if(!group.validId(post?.id)||own.has(post.id))continue;
      if(published.has(post.id)){published.set(post.id,null);continue;}
      const valid=(post.state===undefined||post.state==='approved')&&
        typeof post.published==='string'&&Number.isFinite(Date.parse(post.published));
      published.set(post.id,valid?post:null);
    }
    const active=[...published.values()].filter(Boolean);
    const fresh=group.priority(state,active,mine).map(row=>({row,status:'new'}));
    const tried=[];
    for(const attempt of window.StudioLog.list(state).plays){
      const post=published.get(attempt.id.split('@')[1]);
      if(!post)continue;
      const row=group.resolve(post);
      if(row?.id!==attempt.id)continue;
      tried.push({row,status:attempt.correct?'correct':'retry',corrected:attempt.correct&&attempt.missed});
    }
    return [...fresh,...tried.filter(q=>q.status==='retry'),...tried.filter(q=>q.status==='correct')];
  }

  function mount(panel,{cloud,state,add,button,back,play,view,remember}){
    const code=cloud?.code;
    let left=false,loading=false;
    panel.replaceChildren();
    const root=add(panel,'div','studio-library');
    const active=()=>!left&&root.isConnected&&panel.contains(root);
    const sameSession=()=>cloud?.code===code&&!cloud?.g12;
    const bar=add(root,'div','case-bar');
    button(bar,'exit','‹ Studio',()=>{
      if(!active())return;
      left=true;
      back();
    });
    const title=add(root,'h1','','Class practice');
    title.tabIndex=-1;
    title.focus({preventScroll:true});
    const notice=add(root,'p','studio-help');
    notice.setAttribute('role','status');
    const content=add(root,'div','library-content');
    function signIn(){
      content.replaceChildren();
      notice.textContent='Sign in with a G11 class account to practise approved questions.';
    }

    function show(questions){
      if(!questions.length){
        notice.textContent='Questions from your classmates will appear here after teacher approval.';
        return;
      }
      notice.textContent='';
      const total=questions.length;
      const done=questions.filter(q=>q.status!=='new').length;
      const retry=questions.filter(q=>q.status==='retry').length;
      const line=add(content,'div','library-progress');
      add(line,'span','',done+' of '+total+' practised'+(retry?' · '+retry+' to retry':''));
      const progress=add(line,'progress');
      progress.setAttribute('aria-label','Questions practised');
      progress.max=total;
      progress.value=done;

      const filters=add(content,'div','library-filters');
      const result=add(content,'div','library-list');
      const kinds=[...new Set(questions.map(q=>q.row.kind))].sort((a,b)=>a-b);
      const states=Object.keys(labels).filter(s=>questions.some(q=>q.status===s));
      function select(label,options,saved){
        if(total<5||options.length<3)return null;
        const input=add(filters,'select');
        input.setAttribute('aria-label',label);
        for(const [value,text] of options)add(input,'option','',text).value=String(value);
        input.value=String(options.some(([v])=>v===saved)?saved:options[0][0]);
        input.onchange=()=>render(false);
        return input;
      }
      const topic=select('Topic',[[-1,'All topics'],...kinds.map(k=>[k,filtersByTopic[k]])],view?.topic);
      const status=select('Practice status',[['all','Any status'],...states.map(s=>[s,labels[s]])],view?.status);
      function render(restore){
        if(!active())return;
        if(!sameSession())return signIn();
        const filter={topic:topic?Number(topic.value):-1,status:status?.value||'all'};
        const save=index=>remember({...filter,index,y:window.scrollY});
        const matches=questions.filter(q=>(filter.topic===-1||filter.topic===q.row.kind)&&
          (filter.status==='all'||filter.status===q.status));
        result.replaceChildren();
        if(!restore)save(-1);
        if(!matches.length){
          notice.textContent='No questions match these filters.';
          button(result,'library-reset','Show all questions',()=>{
            if(topic)topic.value='-1';
            if(status)status.value='all';
            render(false);
            (topic||status).focus({preventScroll:true});
          });
          return;
        }
        notice.textContent='';
        const controls=matches.map(({row,status,corrected},i)=>{
          const lead=i===0&&status!=='correct';
          const item=button(result,'library-item'+(lead?' library-next':''),'',()=>{
            if(!active()||!result.contains(item))return;
            if(!sameSession())return signIn();
            save(i);
            left=true;
            play(row.id);
          });
          const copy=add(item,'span','studio-question-copy');
          const meta=add(copy,'span','library-meta');
          add(meta,'strong','',topics[row.kind]);
          const badge=corrected?'Corrected':labels[status];
          add(meta,'small','library-'+status,badge+(row.skill!==undefined?' · Rewrite':''));
          const prompt=add(copy,'span','studio-question-prompt',row.item.prompt);
          window.ExamLayout?.preview(prompt);
          if(lead)add(item,'span','library-action',status==='retry'?'Retry':'Try');
          else add(item,'i','lab-chevron').setAttribute('aria-hidden','true');
          return item;
        });
        // Do not move focus if the learner used Back or Tab during the read.
        if(restore&&document.activeElement===title&&Number.isInteger(view?.index)&&view.index>=0){
          const target=controls[Math.min(view.index,controls.length-1)];
          if(Number.isFinite(view.y)&&view.y>=0)window.scrollTo(0,view.y);
          target.focus({preventScroll:true});
          target.scrollIntoView({block:'nearest',behavior:'instant'});
        }
      }
      render(true);
    }

    async function load(){
      if(!active()||loading)return;
      if(!cloud||!sameSession()||!code)return signIn();
      loading=true;
      content.replaceChildren();
      notice.textContent='Checking approved questions…';
      try{
        const [posts,mine]=await Promise.all([cloud.classQuestions(),cloud.myProposals()]);
        if(!active())return;
        if(!sameSession())return signIn();
        show(collect(state,posts,mine));
      }catch{
        if(!active())return;
        if(!sameSession())return signIn();
        notice.textContent='Could not load class questions. Check your connection and try again.';
        content.replaceChildren();
        const retry=button(content,'primary','Try again',()=>{
          if(!content.contains(retry))return;
          title.focus({preventScroll:true});
          return load();
        });
        if(document.activeElement===title)retry.focus({preventScroll:true});
      }finally{loading=false;}
    }
    return load();
  }
  return Object.freeze({mount});
})();

;
'use strict';

window.QuestionStudio=(()=>{
  const codes=window.StudioCodes,log=window.StudioLog,group=window.StudioClass;
  const {format,line}=window.StudioEditor;
  const title=row=>row.skill===undefined?codes.tools[row.kind].name:
    ['Number systems','Signed integers','Character encoding','Images','Sound sampling','Compression'][row.kind];
  const name=row=>row.skill===undefined?'Question Studio':row.style?'Step by step':'Concise rewrite';
  const misses=state=>log.list(state).plays.filter(p=>p.missed).sort((a,b)=>a.correct-b.correct);
  function describe(ref){
    const row=codes.parse(ref.id);
    return {ref,kind:'studio',type:name(row),topic:title(row),
      prompt:row.post?'Open the approved class version.':row.item.prompt,action:'Try again'};
  }
  function art(host){
    const ns='http://www.w3.org/2000/svg';
    function shape(owner,tag,attrs){
      const node=document.createElementNS(ns,tag);
      Object.entries(attrs).forEach(([k,v])=>node.setAttribute(k,v));
      owner.append(node);return node;
    }
    const icon=shape(host,'svg',{viewBox:'0 0 72 60',class:'case-art','aria-hidden':'true'});
    const path=(d,fill)=>shape(icon,'path',{d,fill});
    const rect=(x,y,width,height,rx,fill)=>shape(icon,'rect',{x,y,width,height,rx,fill});
    shape(icon,'ellipse',{cx:35,cy:53,rx:28,ry:4,fill:'#ecc2b3'});
    rect(8,11,41,41,7,'#b74c33');rect(8,8,41,41,7,'#ed7653');
    rect(14,8,35,38,5,'#fffdf4');
    for(const y of [15,25,35])rect(6,y,12,4,2,'#664041');
    rect(23,15,17,4,2,'#e9b394');rect(23,23,14,4,2,'#e9b394');
    path('M29 49L32 36L55 9L66 18L43 45Z','#f0a123');
    path('M32 36L39 42L60 16L55 9Z','#ffd65d');
    path('M53 12L59 5Q62 2 65 5L69 9Q71 11 68 15L63 21Z','#226456');
    path('M32 36L43 45L29 49Z','#ffe1a6');path('M29 49L30 43L35 47Z','#674341');
  }
  function tile(host,state,open,{add,button}){
    host.classList.add('with-studio');
    const b=button(host,'case-tile studio-tile','',()=>open());
    b.dataset.studio='';art(b);
    const text=add(b,'span','case-tile-text');
    add(text,'strong','','Question Studio');
    const count=log.list(state).mine.length;
    const shared=window.ClassCloud?.code&&!window.ClassCloud.g12;
    add(text,'small','',shared?'Class practice & writing':count?count+' created':'Write a challenge');
  }
  function mistakes(host,rows,open,{add,button}){
    if(!rows.length)return;
    const list=add(host,'details','book-group case-misses studio-misses');
    const count=rows.filter(r=>!r.correct).length;
    list.open=!!count;
    add(list,'summary','',count?'Question Studio · '+count+' to retry':'Question Studio · All corrected');
    for(const item of rows){
      const row=codes.parse(item.id);
      const block=add(list,'article','mistake'),bar=add(block,'div','book-line');
      const copy=add(bar,'div','');
      add(copy,'strong','',title(row));
      add(copy,'span','book-date',(row.correct?'Corrected':'Retry')+' · '+name(row));
      button(bar,'small-btn',item.correct?'Revisit':'Retry',()=>open('#studio/try/'+row.id,'mistakes')).dataset.retryStudio=row.id;
    }
  }
  function mount(host,api){
    const {add,button,sketch,state,open,exit,target,source,save,day,marks,drafts,topics,cloud}=api;
    function showQuestion(parent,tag,cls,text){
      const node=add(parent,tag,cls,text);
      window.ExamLayout?.preview(node);
    }
    const panel=add(host,'section','lesson case-panel studio-panel');
    const {mine,plays}=log.list(state);
    const listName=source==='feed'?'Class practice':source==='mine'?'My questions':
      api.returnRound?'Results':source==='mistakes'?'Mistakes':source==='saved'?'Saved':'Practice';
    const base=()=>open();
    const collection=()=>open('#studio/mine');
    const manage=id=>open('#studio/mine/'+id);
    const move=()=>{
      panel.replaceChildren();
      panel.focus({preventScroll:true});
      if(window.scrollY>panel.offsetTop)panel.scrollIntoView({block:'start',behavior:'instant'});
    };
    function bar(back,label,action){
      const top=add(panel,'div','case-bar');
      button(top,'exit','‹ '+back,action);
      add(top,'strong','',label);return top;
    }
    function start(){
      const top=bar(listName,'',exit);
      if(mine.length||cloud)button(top,'studio-leave','My questions',collection);
      const banner=add(panel,'div','studio-intro');
      art(banner);
      const copy=add(banner,'div','');
      add(copy,'h1','','Question Studio');
      add(copy,'p','',cloud?'Practise together or write a question.':'Set the values, design two wrong answers and test your question.');
      if(cloud){
        const browse=button(panel,'studio-browse','',()=>open('#studio/feed'));
        const label=add(browse,'span','');
        add(label,'strong','','Class practice');
        add(label,'small','','Teacher-approved questions from classmates');
        add(browse,'i','lab-chevron').setAttribute('aria-hidden','true');
        add(panel,'h2','studio-subtitle','Create a question');
      }
      const grid=add(panel,'div','studio-grid');
      for(const [kind,tool] of codes.tools.entries()){
        const draft=drafts.read(kind);
        const b=button(grid,'studio-topic','',()=>open('#studio/build/'+kind));
        b.dataset.kind=kind;sketch(b,kind);
        const text=add(b,'span','');
        add(text,'strong','',tool.name);
        if(draft)add(text,'small','','Continue draft · Step '+(draft.step+1));
        add(b,'i','lab-chevron').setAttribute('aria-hidden','true');
      }
      add(panel,'p','studio-help',cloud?.previewStudent?
        'Test account · You can practise and design questions privately.':
        'To improve a question you answered, use the link below your round rating.');
    }
    function missing(text){
      move();bar(listName,'Question Studio',exit);
      add(panel,'p','studio-preview',text||'This question is unavailable. Check the complete link.');
      button(panel,'primary','Back to '+listName,exit);
    }
    function library(){
      bar('Studio','',base);
      add(panel,'h2','case-prompt','My questions');
      if(cloud?.previewStudent){
        add(panel,'p','studio-help',mine.length?'Your designs stay in your test profile.':
          'Test a design to keep it here. Test accounts cannot send questions for review.');
      }else if(cloud){
        const queue=add(panel,'section','studio-inbox');
        const status=add(queue,'p','','Checking teacher reviews…');
        status.setAttribute('role','status');
        const states={pending:'In review',approved:'Published',declined:'Not approved',withdrawn:'Withdrawn'};
        cloud.myProposals({includeWording:true}).then(reviews=>{
          if(!queue.isConnected)return;
          const items=reviews.map(r=>({...r,row:codes.parse(r.recipe)}))
            .filter(r=>r.row&&Object.hasOwn(states,r.state)&&group.validId(r.id));
          const count=key=>items.filter(r=>r.state===key).length;
          const past=count('declined')+count('withdrawn');
          status.textContent=items.length?count('approved')+' published · '+count('pending')+' in review':
            'Questions you send to your teacher will appear here.';
          if(!items.length)return;
          const active=add(queue,'div',''),history=add(queue,'details','studio-earlier');
          if(past){
            history.open=!count('approved')&&!count('pending');
            add(history,'summary','','Not published · '+past);
          }else history.remove();
          for(const {row,id,state:decision,wording,custom} of items){
            const archived=['declined','withdrawn'].includes(decision);
            const cell=add(archived?history:active,'div','studio-submission');
            const detail=add(cell,'div','');
            add(detail,'small','',states[decision]+' · '+title(row));
            if(wording||custom)add(detail,'strong','',wording||'Your wording');
            else showQuestion(detail,'strong','',row.item.prompt);
            if(decision==='approved')button(cell,'small-btn','View',()=>open('#studio/class/'+id,'mine'));
            if(archived&&wording&&row.skill!==undefined){
              button(cell,'small-btn','Revise',()=>rewrite(row.skill,row.index,row.style,wording));
            }else if(archived&&!custom){
              button(cell,'small-btn','Edit a copy',()=>copyDraft(row));
            }
          }
        }).catch(()=>{
          if(!queue.isConnected)return;
          status.textContent='Could not load teacher reviews.';
          button(queue,'small-btn','Retry',collection);
        });
      }
      if(mine.length||!cloud)add(panel,'p','studio-help',mine.length+' / '+log.mineLimit+' saved designs');
      if(!mine.length&&!cloud)add(panel,'p','studio-preview','Your questions will appear here once you have tested them.');
      for(const id of mine){
        const row=codes.parse(id),b=button(panel,'studio-list-item','',()=>manage(id));
        add(b,'strong','',title(row));showQuestion(b,'span','',row.item.prompt);
      }
    }
    function copyDraft(row){
      if(row.skill!==undefined)return open('#studio/improve/'+row.skill+'/'+row.index+'/'+row.style);
      const current=drafts.read(row.kind);
      const start=()=>{
        drafts.write({...row,step:0});
        open('#studio/build/'+row.kind);
      };
      if(!current)return start();
      move();bar('Studio','',base);
      add(panel,'h2','case-prompt','You have a draft for this topic');
      showQuestion(panel,'p','studio-preview',codes.tools[row.kind].make(current.a,current.b).prompt);
      button(panel,'primary','Continue draft',()=>open('#studio/build/'+row.kind));
      button(panel,'lab-link','Replace draft with this question',start);
    }
    function mineDetail(row){
      if(!mine.includes(row.id))return missing('This design is private to the profile where you kept it.');
      bar('My questions','',collection);
      const intro=add(panel,'div','studio-intro');art(intro);
      const text=add(intro,'div','');
      add(text,'h2','','Question ready');
      add(text,'p','',title(row));
      showQuestion(panel,'p','studio-preview remix-copy',row.item.prompt);
      if(row.picks)add(panel,'p','studio-options',codes.options(row).map(n=>format(row.item,n)).join('   ·   '));
      const details=add(panel,'details','studio-reason');
      add(details,'summary','','Answer and working');
      add(details,'p','',row.item.why||row.item.explanation);
      const slot=add(panel,'div','studio-review');
      group.request(slot,row,api);
      if(api.returnRound)button(panel,'lab-link','Back to results',exit);
      button(panel,'lab-link','Edit a copy',()=>copyDraft(row));
      const remove=add(panel,'details','studio-remove');
      add(remove,'summary','','Remove from My questions');
      add(remove,'p','','This removes your saved copy. It leaves teacher reviews and approved questions unchanged.');
      button(remove,'small-btn','Remove this copy',()=>{
        if(log.update(state,'remove',row.id,undefined,day(),save))collection();
        else add(remove,'p','error','Could not remove this copy.');
      });
    }
    function rewrite(skill,index,style,initialWording){
      const id='2/'+skill+'/'+index+'/'+style;
      const row=codes.parse(id);
      if(!row)return missing();
      move();
      const account=cloud?.code;
      window.StudioRemixView.edit(panel,{...api,skill,index,style,initialWording,viewSubmissions:collection,
        exit:initialWording?collection:api.returnRound||base,
        suggest:cloud?async(text,choice)=>{
          const recipe='2/'+skill+'/'+index+'/'+choice;
          const own=await cloud.myProposals({includeWording:true});
          if(!panel.isConnected||account!==cloud.code)return false;
          const normalize=s=>s?.trim().normalize('NFKC').replace(/\s+/g,' ');
          const duplicate=own.find(p=>p.recipe.startsWith('2/'+skill+'/'+index+'/')&&
            ['approved','pending'].includes(p.state)&&normalize(p.wording)===normalize(text));
          if(duplicate)return duplicate.state;
          await cloud.propose(recipe,text);return true;
        }:undefined,
        share:choice=>open('#studio/test/2/'+skill+'/'+index+'/'+choice)
      });
    }
    function test(row){
      const edit=()=>rewrite(row.skill,row.index,row.style);
      window.StudioRemixView.play(panel,{...api,...row,exit:edit,preview:true,
        finish:(correct,item,raw,actions)=>{
          if(!correct){
            button(actions,'primary','Try again',()=>open(target));return;
          }
          if(log.update(state,'keep',row.id,undefined,day(),save))return manage(row.id);
          add(actions,'p','studio-warning',mine.length>=log.mineLimit?'My questions is full. Remove a design to make room.':'Could not save this version.');
          button(actions,'primary','My questions',collection);
        }
      });
    }
    function play(row,own=false){
      const {item,id}=row;
      const prev=plays.find(r=>r.id===id);
      let attempt=0;
      function record(right){
        if(own)return true;
        if(!log.update(state,'play',id,right,day(),save))return false;
        api.remember(true);return true;
      }
      function actions(area,right){
        if(!own){
          if(!right&&api.persistent)add(area,'p','studio-help','Saved in Mistakes.');
          group.clarity(area,row,api);
        }
        if(right&&source!=='skills')button(area,'primary','Back to '+listName,exit);
        else if(right)button(area,'primary',own?'Back to Studio':'Make your version',own?base:()=>copyDraft(row));
        else button(area,'primary','Try again',()=>{attempt++;ask();});
        if(row.post&&own)group.share(area,id,{add,button});
        if(!right&&source==='skills')button(area,'lab-link','Make your version',()=>copyDraft(row));
      }
      function result(right,selected){
        move();
        const top=bar(listName,'Question Studio',exit);
        marks.mount(top,{kind:'studio',id},{compact:true,label:title(row)});
        const titleText=right?(prev?.missed||attempt?'Corrected':'Correct'):'Check the reasoning';
        const h=add(panel,'h2','case-prompt',titleText);
        h.tabIndex=-1;h.focus({preventScroll:true});
        showQuestion(panel,'p','studio-preview remix-copy',item.prompt);
        const box=add(panel,'div','case-solution');
        if(!right&&selected!==undefined){
          add(box,'p','case-incorrect','You chose '+format(item,selected)+'.');
          const feedback=line(item,selected);
          if(feedback)add(box,'p','',feedback.why);
        }
        add(box,'strong','case-best','Answer · '+(row.picks?format(item,item.answer):item.answer));
        add(box,'p','',item.why||item.explanation);
        actions(panel,right);
      }
      function ask(){
        move();api.remember(false);
        if(row.skill!==undefined){
          window.StudioRemixView.play(panel,{...api,...row,preview:false,
            finish:(right,item,raw,host)=>{
              if(!record(right)){
                const error=add(host,'p','error','Could not save your answer.');
                const retry=button(host,'primary','Retry saving',()=>{
                  if(record(right)){error.remove();retry.remove();actions(host,right);}
                });return;
              }
              actions(host,right);
            }
          });
          marks.mount(panel.querySelector('.case-bar'),{kind:'studio',id},{compact:true,label:title(row)});return;
        }
        const top=bar(listName,'Question Studio',exit);
        marks.mount(top,{kind:'studio',id},{compact:true,label:title(row)});
        add(panel,'p','eyebrow',row.post?'Teacher approved · '+title(row):title(row));
        showQuestion(panel,'h2','case-prompt',item.prompt);
        const details=add(panel,'details','studio-reason');
        add(details,'summary','','Hint');add(details,'p','',item.hint);
        const values=codes.options(row,attempt);
        window.CasePractice.choose(panel,{question:'Choose one answer',choices:values.map(n=>format(item,n)),kind:'reasons',
          cta:'Check answer',submit:i=>{
            const right=values[i]===item.answer;
            if(!record(right))return false;
            result(right,values[i]);return true;
          }});
      }
      if(api.restore&&prev&&!own){api.remember(true);result(prev.correct);}
      else ask();
    }
    async function resolve(post,expected){
      if(!cloud)return missing('Sign in with your class account to open this question.');
      const load=add(panel,'p','studio-help','Checking teacher approval…');
      try{
        const [posts,own]=await Promise.all([cloud.classQuestions(),cloud.myProposals()]);
        if(!load.isConnected)return;
        const row=group.resolve(posts.find(p=>p.id===post));
        if(!row||expected&&expected!==row.id)return missing('This question is no longer available to your class.');
        play(row,own.some(p=>p.id===post));
      }catch{
        if(!load.isConnected)return;
        missing('Could not load the class question. Check your connection.');
        button(panel,'lab-link','Try again',()=>open(target,source,api.restore));
      }
    }
    if(target==='#studio')return start();
    if(target==='#studio/feed')return window.StudioLibrary.mount(panel,{
      cloud,state,add,button,back:base,view:api.view,remember:api.rememberView,
      play:id=>open('#studio/try/'+id,'feed')
    });
    if(target==='#studio/mine')return library();
    const build=/^#studio\/build\/([0-5])$/.exec(target);
    if(build){
      const kind=Number(build[1]),d=drafts.read(kind)||window.StudioDrafts.fresh(kind);
      return window.StudioEditor.design(panel,d,{...api,done:manage});
    }
    const edit=/^#studio\/improve\/(\d{1,2})\/(\d{1,2})(?:\/([01]))?$/.exec(target);
    if(edit)return rewrite(+edit[1],+edit[2],Number(edit[3]||0));
    const active=/^#studio\/class\/([0-9a-f]{32})$/.exec(target);
    if(active)return resolve(active[1]);
    const route=/^#studio\/(mine|try|test)\/(.+)$/.exec(target);
    const row=route&&codes.parse(route[2]);
    if(!row)return missing();
    if(route[1]==='mine')return mineDetail(row);
    if(route[1]==='test')return !row.post&&row.skill!==undefined?test(row):missing();
    if(row.post)return resolve(row.post,row.id);
    play(row);
  }
  return Object.freeze({tile,misses,mistakes,describe,mount,suggest:group.suggest});
})();

;
'use strict';

// Original short Paper 2 practice. Item order is stable within each topic.
window.RecapG11=[
  {id:'array',name:'Array indices',chapter:10,items:[
    {
      prompt:'Readings are stored in increasing index order. Which index holds the second reading?',
      code:'DECLARE Reading :\n    ARRAY[3:7] OF INTEGER',
      choices:['2','4','5'],answer:1,
      why:'The first index is 3. Moving one position forward gives index 4.',
      tip:'Place the first reading at the lower bound, then count on.'
    },
    {
      prompt:'The first index selects a row and the second selects a column. Which expression reads the last column of row 2?',
      code:'DECLARE Grid :\n    ARRAY[1:3, 0:4] OF INTEGER',
      choices:['Grid[4, 2]','Grid[2, 5]','Grid[2, 4]'],answer:2,
      why:'Row 2 supplies the first index. The five columns run from 0 to 4, so the final column has index 4.',
      tip:'Check the upper bound of the column range separately from the row range.'
    },
    {
      prompt:'After this attempted swap, what are Key[1] and Key[2], in that order?',
      code:'Key[1] ← 8\nKey[2] ← 6\nKey[2] ← Key[1]\nKey[1] ← Key[2]',
      choices:['8, 8','6, 8','6, 6'],answer:0,
      why:'The third line replaces 6 with 8. The last line copies that 8 back. A swap needs to preserve the original 6.',
      tip:'Cross out the old value as soon as each assignment runs.'
    },
    {
      prompt:'Make room at index 2 by moving B, C and D one place right. No temporary storage is available. Which assignment must run first?',
      code:'Index   1  2  3  4  5\nSlot    A  B  C  D  –\n– means empty',
      choices:['Slot[3] ← Slot[2]','Slot[5] ← Slot[4]','Slot[4] ← Slot[3]'],answer:1,
      why:'Moving D into the empty slot keeps every value available. Moving B or C first would overwrite a value still needed.',
      tip:'Find a destination that holds nothing you need to keep.'
    }
  ]},
  {id:'stack',name:'Stacks',chapter:10,items:[
    {
      prompt:'An empty stack receives these operations in order. Which item does the final POP return?',
      code:'PUSH 10\nPUSH 20\nPOP\nPUSH 30\nPOP\nPOP',
      choices:['20','30','10'],answer:2,
      why:'The first POP removes 20. The next removes 30, leaving 10 for the final POP.',
      tip:'Add and remove items at the same end of your sketch.'
    },
    {
      prompt:'A stack grows towards higher indices. Top is the index of the current top item. With Top = 2 and space available, how should 9 be pushed?',
      choices:['Increase Top, then write 9 at Top','Write 9 at Top, then increase Top','Decrease Top, then write 9 at Top'],answer:0,
      why:'Index 2 is occupied. Increasing Top by one first lets the new item go into index 3.',
      tip:'Decide whether the pointer currently identifies a used slot or a spare one.'
    },
    {
      prompt:'A stack uses slots 1 to 4. Free starts at 1 and increases by one after every push. There have been no pops. Which value of Free means the stack is full?',
      choices:['4','1','5'],answer:2,
      why:'After four pushes, all four slots are used. Free has advanced from 1 to 5, beyond the last slot.',
      tip:'Follow the pointer after the fourth write as well as before it.'
    },
    {
      prompt:'A drawing app pushes each edit onto an undo stack. Three different edits are stored. How can it show the next edit to undo without changing the stack?',
      choices:['Pop the top item','Peek at the top item','Read the bottom item'],answer:1,
      why:'Undo targets the most recent edit. Peek reads that item while leaving it available for a later undo.',
      tip:'Separate reading an item from removing it.'
    }
  ]},
  {id:'queue',name:'Queues',chapter:10,items:[
    {
      prompt:'Print jobs leave in arrival order. Which job is at the front after these events?',
      code:'Front to rear: P, Q, R\nAdd S\nRemove one job\nAdd T\nRemove one job',
      choices:['R','Q','T'],answer:0,
      why:'P and then Q leave the queue. The remaining order is R, S, T.',
      tip:'Add new jobs at the rear and cross out each departing job at the front.'
    },
    {
      prompt:'A circular queue uses slots 1 to 5 in ascending order. Only slots 4 and 5 are occupied. Rear points to the last item at slot 5. Where will the next item be stored?',
      choices:['Slot 0','Slot 1','Slot 5'],answer:1,
      why:'After slot 5 the queue wraps to its first valid slot, 1. Slot 5 still holds an item.',
      tip:'Check the lower bound before wrapping around.'
    },
    {
      prompt:'All four slots of a circular queue can be used. Front is the next read index and Free is the next write index. Count is the number of items. Which operation can succeed now?',
      code:'Front = 2\nFree  = 2\nCount = 4',
      choices:['Both adding and removing','Adding only','Removing only'],answer:2,
      why:'Count equals the capacity, so an item can leave but there is no room to add one. Equal indices alone cannot distinguish full from empty.',
      tip:'Compare the item count with the number of usable slots.'
    },
    {
      prompt:'Removing an item leaves its old value in the array. Count records the number of live items. How should the next removal request be handled?',
      code:'Count = 0\nFront = 3\nJob[3] = "POSTER"',
      choices:['Report an empty queue','Return POSTER','Advance Front and read the next slot'],answer:0,
      why:'There are no live items. The old text in slot 3 belongs to a job that has already left.',
      tip:'Which variable says how many jobs are still waiting?'
    }
  ]},
  {id:'linked',name:'Linked lists',chapter:10,items:[
    {
      prompt:'Head points to the first node. Follow Link until the null pointer -1. Which data value is visited second?',
      code:'Head = 3\nIndex   Data   Link\n  1      V      -1\n  2      S       1\n  3      M       2',
      choices:['V','S','M'],answer:1,
      why:'Head selects node 3, which stores M. Its Link field points to node 2, which stores S.',
      tip:'Begin at Head and follow one link. The table is in storage order.'
    },
    {
      prompt:'Link stores the index of the next node. Node 2 points to node 5. Insert node 7 between them. What should Link[2] and Link[7] be, in that order?',
      choices:['7, 5','5, 7','7, 2'],answer:0,
      why:'The new chain is 2 → 7 → 5. Node 7 must point to the old successor of node 2.',
      tip:'Draw the three nodes in the required visiting order.'
    },
    {
      prompt:'The active list starts at Head. Which single assignment removes its first node from the chain while keeping all later nodes? Ignore the free list.',
      code:'Head = 4\nLink[4] = 2\nLink[2] = 5\nLink[5] = -1   // null',
      choices:['Head ← Head + 1','Link[Head] ← -1','Head ← Link[Head]'],answer:2,
      why:'The second node is at index 2. Moving Head to Link[4] makes that node the start and preserves the link to node 5.',
      tip:'Identify the node that should become the new head.'
    },
    {
      prompt:'Free points to the first unused node. The allocator takes one node from the front of this free list. Which node is taken and what is the new Free value?',
      code:'Free = 6\nLink[6] = 3\nLink[3] = 9\nLink[9] = -1   // null',
      choices:['Take 3, Free becomes 6','Take 6, Free becomes 3','Take 6, Free becomes 9'],answer:1,
      why:'The allocator takes node 6. Its saved link leads to node 3, the next available node.',
      tip:'Read the link from the current free node before reusing it.'
    }
  ]},
  {id:'records',name:'Records',chapter:10,items:[
    {
      prompt:'A product record must store a five-digit code exactly as entered, including leading zeros such as 00291. Which field type preserves all five characters directly?',
      choices:['STRING','INTEGER','CHAR'],answer:0,
      why:'A string keeps the whole sequence. An integer loses the leading zeros and a CHAR stores just one character.',
      tip:'Decide whether the code represents a quantity or a sequence of symbols.'
    },
    {
      prompt:'Each TBook record has an integer field Copies. Which assignment sets the number of copies in the third record to 4?',
      code:'DECLARE Shelf :\n    ARRAY[1:8] OF TBook',
      choices:['Shelf.Copies[3] ← 4','Shelf[3] ← 4','Shelf[3].Copies ← 4'],answer:2,
      why:'Shelf[3] selects one TBook record. The dot then selects its Copies field for the update.',
      tip:'Select one element of the array before selecting its field.'
    },
    {
      prompt:'Two records each contain Team and Score. A faulty sort swaps only their Score fields. What does the first record contain after the swap?',
      code:'Index   Team   Score\n  1     Red      2\n  2     Blue     5',
      choices:['Blue, 5','Red, 5','Red, 2'],answer:1,
      why:'The first Team field stays Red but its Score becomes 5. Swapping whole records would keep each score with its team.',
      tip:'Mark the fields that change and leave all other fields in place.'
    },
    {
      prompt:'A route has 12 stops. Each needs a name, a distance and a flag showing whether it is open. Which design lets Stop[4] alone retrieve all three details with their own types?',
      choices:['An array of 12 stop records','An array of 36 integers','Three separate arrays of 12 values'],answer:0,
      why:'One record groups the three typed fields. Selecting one element retrieves that whole record. Separate arrays require three element accesses.',
      tip:'Look for one array element that can contain different kinds of data.'
    }
  ]},
  {id:'trace',name:'Tracing algorithms',chapter:9,items:[
    {
      prompt:'What value is output after this loop?',
      code:'Sum ← 0\nFOR N ← 1 TO 3\n    IF N >= 2 THEN\n        Sum ← Sum + N\n    ENDIF\nNEXT N\nOUTPUT Sum',
      choices:['3','5','6'],answer:1,
      why:'The test fails for 1. The loop adds 2 and then 3, leaving Sum equal to 5.',
      tip:'Record a running total and update it only when the condition is true.'
    },
    {
      prompt:'What is output when this REPEAT loop finishes?',
      code:'N ← 4\nREPEAT\n    N ← N + 2\nUNTIL N >= 4\nOUTPUT N',
      choices:['4','8','6'],answer:2,
      why:'The body runs once before the first test. N becomes 6 and the condition is then true, so the loop ends.',
      tip:'Locate the first point where the loop tests its condition.'
    },
    {
      prompt:'What are X and Y, in that order, after both IF statements?',
      code:'X ← 2\nY ← 5\nIF X < Y THEN\n    X ← Y\nENDIF\nIF X = Y THEN\n    Y ← Y + 1\nENDIF',
      choices:['5, 6','5, 5','2, 6'],answer:0,
      why:'The first IF sets X to 5. The second IF now sees two equal values and increases Y to 6.',
      tip:'Use the updated values when you reach the second test.'
    },
    {
      prompt:'The input values are 3, 7, 0, 9 in that order. How many times is INPUT executed before the loop stops?',
      code:'INPUT Value\nWHILE Value <> 0 DO\n    OUTPUT Value\n    INPUT Value\nENDWHILE',
      choices:['2','3','4'],answer:1,
      why:'The program reads 3, then 7, then the stop value 0. It never reads 9.',
      tip:'Count the initial read and the read that supplies the stop value.'
    }
  ]},
  {id:'parameters',name:'Parameters',chapter:11,items:[
    {
      prompt:'What is output after this procedure call?',
      code:'PROCEDURE Raise(BYVAL N : INTEGER)\n    N ← N + 2\nENDPROCEDURE\nCount ← 4\nCALL Raise(Count)\nOUTPUT Count',
      choices:['6','2','4'],answer:2,
      why:'BYVAL gives N a copy of 4. The local copy becomes 6 while the caller’s Count stays 4.',
      tip:'Track the caller’s variable separately from the local parameter.'
    },
    {
      prompt:'After the call, what are A and B, in that order?',
      code:'PROCEDURE Add(BYREF X : INTEGER,\n              BYVAL Y : INTEGER)\n    X ← X + Y\n    Y ← 0\nENDPROCEDURE\nA ← 3\nB ← 2\nCALL Add(A, B)',
      choices:['5, 2','5, 0','3, 2'],answer:0,
      why:'X refers to A, so A becomes 5. Y holds a copy of B, so setting Y to zero leaves B equal to 2.',
      tip:'Match each argument to its parameter and mark which one shares storage.'
    },
    {
      prompt:'Reset must change its caller’s integer variable through a BYREF parameter. Count is an integer variable. Which call passes a writable variable?',
      code:'PROCEDURE Reset(BYREF N : INTEGER)\n    N ← 0\nENDPROCEDURE',
      choices:['CALL Reset(7)','CALL Reset(Count)','CALL Reset(Count + 1)'],answer:1,
      why:'Count identifies storage that Reset can update. A literal and a calculated value do not name writable variables.',
      tip:'Ask which argument could also appear on the left of an assignment.'
    },
    {
      prompt:'Bonus must supply an integer directly to this expression. Which design allows the assignment to work?',
      code:'Total ← Base + Bonus(Points)',
      choices:['A procedure that outputs a number','A procedure that changes Points by reference','A function that returns an integer'],answer:2,
      why:'A function call provides a value for the addition. Printing a number or changing a parameter does not supply that expression value.',
      tip:'Look for the construct that can be used as an operand of +.'
    }
  ]},
  {id:'testing',name:'Testing',chapter:12,items:[
    {
      prompt:'The required valid range is 3 to 12 inclusive. Which single test value exposes the error in this condition?',
      code:'Valid ← (N >= 3) AND (N < 12)',
      choices:['3','12','13'],answer:1,
      why:'The specification accepts 12. The strict upper comparison rejects it. Both 3 and 13 receive the intended result.',
      tip:'Compare the required and actual results at each end of the range.'
    },
    {
      prompt:'A checkout calls DeliveryFee(Zone), which is unfinished. To test the checkout total now, what should a test stub for DeliveryFee do?',
      choices:['Accept Zone and return a known fee','Call the checkout with test orders','Remove the fee from the total'],answer:0,
      why:'The stub stands in for the missing function and returns a predictable fee. The tester can then check the addition.',
      tip:'Consider which module is missing and what the caller expects back.'
    },
    {
      prompt:'A timing module outputs milliseconds. A results module expects seconds. Both pass their own unit tests. Which test checks that the actual modules exchange the time correctly?',
      choices:['Test the timing module alone','Test the results module with typed input','Connect both modules and check a known duration'],answer:2,
      why:'Integration testing exercises the interface between the real modules. A known duration reveals any missing unit conversion.',
      tip:'The possible fault lies where one module hands data to the other.'
    },
    {
      prompt:'A PIN must contain exactly four characters, all digits. Which input breaks only the length rule?',
      choices:['"02A5"','"023"','"0215"'],answer:1,
      why:'023 contains only digits but has three characters. 02A5 fails the digit check, and 0215 meets both rules.',
      tip:'Keep the character type valid while varying the number of characters.'
    }
  ]}
];

;
'use strict';

// Optional code blocks hold a table, trace or expression. The tip guides a
// second attempt, before the explanation is shown.
window.RecapG12=[
  {id:'gates',name:'Logic gates and K-maps',chapter:15,items:[
    {
      prompt:'Two sensors each output 0 or 1. A warning light must come on only when the sensors disagree. Which gate can drive the light?',
      choices:['OR','XOR','AND'],answer:1,
      why:'XOR gives 1 for 01 and 10, and 0 for both matching pairs.',
      tip:'Check both the 01 and 11 input pairs.'
    },
    {
      prompt:'A controller needs a signal that is 0 when both switches are 1 and is 1 in every other case. Which single gate gives this output?',
      choices:['NAND','NOR','AND'],answer:0,
      why:'AND gives 1 only for 11. NAND inverts that result.',
      tip:'First find a gate that gives the opposite output.'
    },
    {
      prompt:'A safety circuit uses one NAND gate followed by a NOR gate. With the input values below, what are the intermediate signal P and the output Q?',
      code:'A = 1   B = 1   C = 0\nP = A NAND B\nQ = P NOR C',
      choices:['P = 1, Q = 0','P = 0, Q = 0','P = 0, Q = 1'],answer:2,
      why:'NAND inverts 1 AND 1 to give P = 0. NOR inverts 0 OR 0 to give Q = 1.',
      tip:'Find P first. Each gate inverts the result of its underlying operation.'
    },
    {
      prompt:'In this Karnaugh map, columns give AB and rows give C. Which product term covers exactly the two 1s?',
      code:'C   00  01  11  10\n0    0   0   0   0\n1    1   0   0   1',
      choices:['(NOT A) AND C','(NOT B) AND C','B AND C'],answer:1,
      why:'The outer columns are adjacent. A changes, but B stays 0 and C stays 1.',
      tip:'Compare column labels 00 and 10. Keep only the fixed variables.'
    },
    {
      prompt:'Columns give AB and rows give C. How few rectangular groups can cover every 1 in this Karnaugh map without including a 0? Groups may overlap.',
      code:'C   00  01  11  10\n0    1   1   1   0\n1    1   1   1   0',
      choices:['Two groups','One group','Three groups'],answer:0,
      why:'Six cells cannot form one group. Two blocks of four can overlap in column 01.',
      tip:'A group must contain a power of two cells. Try to use both rows.'
    }
  ]},
  {id:'processor',name:'Processors and interrupts',chapter:15,items:[
    {
      prompt:'An image processor sends one instruction to many lanes. Each lane applies it to a different pixel at the same time. Which processor class fits?',
      choices:['MIMD','SISD','SIMD'],answer:2,
      why:'There is a single instruction stream acting on multiple data streams.',
      tip:'Count instruction streams separately from the pixels being processed.'
    },
    {
      prompt:'A Harvard processor has separate instruction and data buses. Each bus handles one transfer per cycle. Which pair can use the two buses in one cycle?',
      choices:['Fetch an instruction and read a data value','Fetch two instructions','Read two data values'],answer:0,
      why:'An instruction fetch and a data read use different buses. The other pairs compete for one bus.',
      tip:'Assign each transfer to the bus that carries that type of information.'
    },
    {
      prompt:'A pipeline has fetched instructions after a branch. The branch is taken and those instructions are on the wrong path. What should the processor do?',
      choices:['Finish the wrong-path instructions first','Discard them and fetch from the branch target','Restart the program at its first instruction'],answer:1,
      why:'The wrong-path instructions must not change the program’s result. Fetching resumes at the target.',
      tip:'Which instruction should have an effect immediately after the branch?'
    },
    {
      prompt:'An interrupt is accepted between instructions. Which saved register value tells the processor where to fetch the next instruction of the interrupted program?',
      choices:['Accumulator','Current instruction register','Program counter'],answer:2,
      why:'The saved program counter holds the address at which the program should resume.',
      tip:'Look for an address, rather than a calculation result or an instruction itself.'
    },
    {
      prompt:'A handler can interrupt a running handler only if it has higher priority. All requests are enabled. Larger numbers mean higher priority. Which handler runs next?',
      code:'Timer      3  running\nKeyboard   1  waiting\nDisk       5  waiting',
      choices:['Timer continues','Disk starts','Keyboard starts'],answer:1,
      why:'The disk request outranks the timer, so its handler starts while the timer handler is suspended.',
      tip:'Compare each waiting priority with the priority of the running handler.'
    }
  ]},
  {id:'scheduling',name:'CPU scheduling',chapter:16,items:[
    {
      prompt:'One CPU runs jobs first come, first served (FCFS) with no switching delay. How long does B wait before it starts?',
      code:'Job  Arrival  CPU time\n A      0        4\n B      1        2',
      choices:['4 units','3 units','1 unit'],answer:1,
      why:'A finishes at time 4. B arrived at time 1, so it waits for 4 − 1 = 3 units.',
      tip:'Waiting starts on arrival, even if the CPU was already busy.'
    },
    {
      prompt:'At time 3 the CPU becomes free. It chooses the shortest job first (SJF) from jobs that have arrived. None of these jobs has run yet. Which starts now?',
      code:'Job  Arrival  CPU time\n A      0        5\n B      2        3\n C      4        1',
      choices:['Job C','Job A','Job B'],answer:2,
      why:'C has not arrived. Of the two available jobs, B needs less CPU time than A.',
      tip:'Cross out jobs that have yet to arrive before comparing their lengths.'
    },
    {
      prompt:'A non-preemptive shortest job first scheduler starts P at time 0. P needs 5 CPU units. Q arrives at time 1 and needs just 1 unit. What happens at time 1?',
      choices:['P keeps the CPU','Q replaces P immediately','P and Q start alternating'],answer:0,
      why:'A non-preemptive scheduler lets P finish its CPU burst. It chooses again at time 5.',
      tip:'Does the arrival of a new job end the current CPU burst?'
    },
    {
      prompt:'A and B arrive together on one CPU. A needs 4 units and B needs 2. FCFS runs A first. SJF runs B first. With no switching delay, how much does SJF reduce the mean waiting time?',
      choices:['2 units','3 units','1 unit'],answer:2,
      why:'The waits are 0 and 4 under FCFS, then 0 and 2 under SJF. The mean falls from 2 to 1.',
      tip:'Include the first job’s zero wait in each mean.'
    },
    {
      prompt:'A long job is ready to run. Every time the CPU becomes free, a shorter job is also ready and is chosen instead. What risk does this show?',
      choices:['Starvation','Deadlock','Thrashing'],answer:0,
      why:'Short jobs keep making progress while the long job may be postponed indefinitely.',
      tip:'Decide whether all jobs are stuck or just one job keeps losing its turn.'
    }
  ]},
  {id:'paging',name:'Virtual memory and paging',chapter:16,items:[
    {
      prompt:'Pages and frames each hold 16 bytes. A program requests virtual page 2 at byte offset 5. Using this page table, where is the byte in RAM?',
      code:'Page   Frame\n  0      2\n  1      5\n  2      3',
      choices:['Frame 2, offset 5','Frame 3, offset 2','Frame 3, offset 5'],answer:2,
      why:'Page 2 maps to frame 3. The position within the page stays at offset 5.',
      tip:'Use the page number as the lookup key. Which part of the address stays fixed?'
    },
    {
      prompt:'A program reads a valid virtual page. The page is on disk and its page table entry says it is absent from RAM. Which event asks the operating system to bring it in?',
      choices:['Page fault','Cache hit','Stack overflow'],answer:0,
      why:'The page is valid but absent, so the access triggers a page fault. The OS loads the page into a frame.',
      tip:'Focus on the missing page in main memory.'
    },
    {
      prompt:'The operating system needs to reuse a RAM frame. Its page has been modified and the copy on disk is out of date. How should the OS preserve the changes?',
      choices:['Replace the page with its old disk copy','Write the changed page back before reusing the frame','Only mark the page as absent'],answer:1,
      why:'The frame holds the latest data. Writing it back prevents changes being lost when the frame is reused.',
      tip:'Which copy would survive if the frame were overwritten now?'
    },
    {
      prompt:'A process needs 10 KiB of storage. The operating system assigns the minimum number of whole 4 KiB pages. How much space is unused in the last page?',
      choices:['2 KiB','3 KiB','4 KiB'],answer:0,
      why:'Three pages provide 12 KiB. The process uses 10 KiB, leaving 2 KiB unused.',
      tip:'Round the required capacity up to a whole number of pages.'
    },
    {
      prompt:'Active processes need more pages than fit in RAM. Most time is spent moving pages to and from disk. With the same hardware, what would most directly reduce this thrashing?',
      choices:['Start more processes','Give each process fewer frames','Run fewer processes at once'],answer:2,
      why:'Fewer active processes compete for frames, so more of their frequently used pages can stay in RAM.',
      tip:'Think about how to reduce the combined demand for RAM.'
    }
  ]},
  {id:'translation',name:'Translation and RPN',chapter:16,items:[
    {
      prompt:'A compiler recognises the characters in count2 as a single identifier. Which stage groups these characters into a token?',
      choices:['Syntax analysis','Lexical analysis','Code generation'],answer:1,
      why:'The lexical analyser groups characters into tokens, including identifiers and operators.',
      tip:'The compiler has not started checking how tokens fit together yet.'
    },
    {
      prompt:'Each token below is valid. The language requires every opening bracket to have a closing bracket. Which compiler stage should detect the problem?',
      code:'total ← (price + tax',
      choices:['Lexical analysis','Code optimisation','Syntax analysis'],answer:2,
      why:'The token sequence breaks a grammar rule because the closing bracket is missing.',
      tip:'Look at how the tokens are arranged, rather than how they are spelt.'
    },
    {
      prompt:'This language does not convert strings to integers automatically. Which symbol table entry for seats lets the compiler reject the assignment?',
      code:'DECLARE seats : INTEGER\nseats ← "full"',
      choices:['Declared data type','Memory address','Source line of declaration'],answer:0,
      why:'The compiler compares the declared type INTEGER with the string value being assigned.',
      tip:'Which property of seats tells you what values it may hold?'
    },
    {
      prompt:'Multiplication takes priority over addition. Which reverse Polish notation (RPN) expression is equivalent to the expression below?',
      code:'x + y * z',
      choices:['x y + z *','x y z * +','x y * z +'],answer:1,
      why:'The first operation combines y and z. Its result is then added to x.',
      tip:'In RPN each operator follows its operands. Locate the multiplication first.'
    },
    {
      prompt:'A stack evaluates this reverse Polish notation (RPN) expression. The slash means division. Which value remains on the stack?',
      code:'8 2 - 3 /',
      choices:['−2','2','6'],answer:1,
      why:'The subtraction gives 8 − 2 = 6. The division then gives 6 ÷ 3 = 2.',
      tip:'For subtraction and division, the first value popped is the right operand.'
    }
  ]},
  {id:'pathfinding',name:'Pathfinding',chapter:18,items:[
    {
      prompt:'A* selects the open node with the lowest g + h. Here g is the cost so far and h estimates the remaining cost. Which node is selected next?',
      code:'Node   g   h\n A     1   6\n B     3   2\n C     6   1',
      choices:['Node C','Node A','Node B'],answer:2,
      why:'The totals for A, B and C are 7, 5 and 7. B has the smallest total.',
      tip:'Look for the smallest row total across both columns.'
    },
    {
      prompt:'In Dijkstra’s algorithm, the tentative distance to N is 8. The shortest distance to M is 3 and the edge from M to N costs 2. What distance should now be recorded for N?',
      choices:['5','8','2'],answer:0,
      why:'Reaching N via M costs 3 + 2 = 5. That improves on the old distance of 8.',
      tip:'Include the cost of reaching M before comparing the two routes to N.'
    },
    {
      prompt:'The true shortest remaining costs from P and Q are 4 and 2 respectively. Which pair of A* estimates avoids overestimating the remaining cost at either node?',
      choices:['P = 5, Q = 1','P = 2, Q = 3','P = 3, Q = 2'],answer:2,
      why:'3 is below 4 and 2 equals 2. The other pairs overestimate at P or Q.',
      tip:'Check each estimate against its own true cost. Equality is allowed.'
    },
    {
      prompt:'A search recorded each node’s predecessor on the best route from S. What is the route from S to G?',
      code:'Node   Previous\n R        S\n T        S\n L        R\n G        L',
      choices:['S → T → L → G','S → R → L → G','G → L → R → S'],answer:1,
      why:'Following predecessors from G gives L, R and S. Reverse that sequence to travel from S.',
      tip:'Start at the goal and work backwards, then check the requested direction.'
    },
    {
      prompt:'All edge costs are non-negative. A* uses g + h, but its estimate h is set to 0 at every node. Which cost now determines priority?',
      choices:['Lowest cost from the start so far','Fewest edges taken','Lowest cost of the last edge alone'],answer:0,
      why:'With h = 0, priority depends only on the path cost g, as in Dijkstra’s algorithm.',
      tip:'Substitute zero into the priority expression before comparing paths.'
    }
  ]},
  {id:'learning',name:'Machine learning',chapter:18,items:[
    {
      prompt:'An inspector marks each training photo as “cracked” or “intact”. A model learns to predict that label for new photos. Which type of learning is used?',
      choices:['Unsupervised learning','Reinforcement learning','Supervised learning'],answer:2,
      why:'Each example has a target label supplied by the inspector. The model learns from these input and output pairs.',
      tip:'Ask whether the correct output is supplied for each training example.'
    },
    {
      prompt:'A library has borrowing patterns but no reader categories. It wants to discover groups of readers with similar habits. Which approach fits?',
      choices:['Unsupervised clustering','Supervised classification','Supervised regression'],answer:0,
      why:'Clustering finds groups in unlabelled data. No predefined reader category is needed.',
      tip:'Are the groups known in advance, or must the model discover them?'
    },
    {
      prompt:'A robot tries different moves in a maze. It gains points for reaching the exit and loses points for collisions. Which learning method uses this feedback to choose future moves?',
      choices:['Supervised learning','Reinforcement learning','Unsupervised learning'],answer:1,
      why:'The points act as rewards and penalties. The robot learns a strategy for maximising its total reward.',
      tip:'Look at what happens after an action. Is the robot given the correct move or a score?'
    },
    {
      prompt:'Training records pair each route with its measured journey time. A model predicts the time for a new route in minutes, including fractions of a minute. Which task is this?',
      choices:['Regression','Classification','Clustering'],answer:0,
      why:'The target is a continuous numerical measurement. Regression predicts such values.',
      tip:'Decide whether the output is a category or a quantity.'
    },
    {
      prompt:'A classifier scores 99% on its training examples and 61% on a large unseen test set from the same population. What problem does this gap most strongly suggest?',
      choices:['Underfitting both sets','Consistently good generalisation','Overfitting the training examples'],answer:2,
      why:'High training accuracy with much weaker results on new examples suggests the model learnt details that do not generalise.',
      tip:'Compare how well the model handles familiar and unfamiliar examples.'
    }
  ]},
  {id:'floating',name:'Floating-point numbers',chapter:13,items:[
    {
      prompt:'The value is a binary mantissa multiplied by 2 to the power of the exponent. Both fields use two’s complement. What is the denary value?',
      code:'Mantissa   0.1010\nExponent   0010',
      choices:['1.25','2.5','5'],answer:1,
      why:'The exponent is +2. Moving the point two places right gives 010.10 in binary, which is 2.5.',
      tip:'Decode the exponent first. Then move the point in the mantissa.'
    },
    {
      prompt:'A non-zero mantissa uses two’s complement with the binary point after the sign bit. Which negative mantissa is normalised?',
      choices:['1.010','1.110','1.100'],answer:0,
      why:'A normalised negative mantissa starts with 10. The other two repeat the sign bit.',
      tip:'Compare the sign bit with the first bit after the point.'
    },
    {
      prompt:'A number equals its binary mantissa times 2 raised to the exponent. The exponent is shown in denary. What new exponent keeps the value unchanged after normalisation?',
      code:'Before   0.0100 × 2^3\nAfter    0.1000 × 2^n',
      choices:['+3','+4','+2'],answer:2,
      why:'The mantissa doubles, so the power of two must halve. Reducing the exponent by one keeps the value unchanged.',
      tip:'Consider how the mantissa changed and compensate in the opposite direction.'
    },
    {
      prompt:'Each format uses 12 bits in total and can represent the required range. Which split gives the finest precision near 1?',
      choices:['6 mantissa bits, 6 exponent bits','8 mantissa bits, 4 exponent bits','4 mantissa bits, 8 exponent bits'],answer:1,
      why:'At the same scale, more mantissa bits allow smaller steps between nearby values.',
      tip:'Which field stores the significant digits of the number?'
    },
    {
      prompt:'Both fields use two’s complement. The binary point follows the sign bit. Multiply the mantissa by 2 raised to the exponent. What is the denary value?',
      code:'Mantissa   1.000\nExponent   1111',
      choices:['−0.5','−2','−1'],answer:0,
      why:'The mantissa is −1 and the exponent is −1. Multiplying by 2⁻¹ halves the value to −0.5.',
      tip:'Decode the sign of each field separately. The sign bit of this mantissa has weight −1.'
    }
  ]}
];

;
'use strict';

// The teacher report needs the public names, without the student app or
// individual questions. Keep this list aligned with the two practice banks.
window.TopicCatalog=Object.freeze({
  g11:[{id:'array',name:'Array indices'},{id:'stack',name:'Stacks'},
    {id:'queue',name:'Queues'},{id:'linked',name:'Linked lists'},
    {id:'records',name:'Records'},{id:'trace',name:'Tracing algorithms'},
    {id:'parameters',name:'Parameters'},{id:'testing',name:'Testing'}],
  g12:[{id:'gates',name:'Logic gates and K-maps'},{id:'processor',name:'Processors and interrupts'},
    {id:'scheduling',name:'CPU scheduling'},{id:'paging',name:'Virtual memory and paging'},
    {id:'translation',name:'Translation and RPN'},{id:'pathfinding',name:'Pathfinding'},
    {id:'learning',name:'Machine learning'},{id:'floating',name:'Floating-point numbers'}]
});

;
'use strict';

// A teacher can mark one show-of-hands choice on the shared screen.
// Nothing survives a change of question, including the optional vote.
window.TopicBoard=(()=>{
  const letters='ABC';
  function menu(root,add){
    const shelf=add(root,'div','topic-board-menu');
    add(shelf,'small','','CAMBRIDGE 9618');
    const heading=add(shelf,'h1','','Topic warm-ups');
    heading.tabIndex=-1;
    add(shelf,'p','','Choose a topic to project. This screen keeps no scores or names.');
    const groups=add(shelf,'div','topic-board-lists');
    for(const [title,bank] of [['G11 · Paper 2',window.RecapG11],['G12 · Paper 3',window.RecapG12]]){
      const list=add(groups,'section','');
      add(list,'h2','',title);
      for(const t of bank.slice().sort((a,b)=>a.chapter-b.chapter)){
        const link=add(list,'a','');
        link.href='#topic/'+t.id;
        add(link,'span','','Ch. '+t.chapter);
        add(link,'strong','',t.name);
        add(link,'i','lab-chevron').setAttribute('aria-hidden','true');
      }
    }
    add(shelf,'p','topic-board-keys','Press A, B or C to mark a class vote. Use the right arrow to reveal the answer or move on.');
    heading.focus({preventScroll:true});
    root.scrollIntoView({block:'start',behavior:'instant'});
  }
  function mount(host,{id,add,button,showList=false}){
    host.replaceChildren();
    const root=add(host,'section','topic-board');
    if(showList)return menu(root,add);
    const junior=window.RecapG11?.find(topic=>topic.id===id);
    const topic=junior||window.RecapG12?.find(topic=>topic.id===id);
    if(!topic?.items?.length){
      const note=add(root,'div','topic-board-empty');
      const heading=add(note,'h1','','Topic unavailable');
      add(note,'p','','Check the topic link and try again.');
      add(note,'a','topic-board-back','Choose a topic').href='#topic';
      heading.tabIndex=-1;
      heading.focus();
      return;
    }
    const {items}=topic;
    function show(index){
      root.replaceChildren();
      const item=items[index];
      const top=add(root,'div','topic-board-top');
      const title=add(top,'div','topic-board-topic');
      add(title,'a','topic-board-back','‹ Topics').href='#topic';
      add(title,'span','',(junior?'G11':'G12')+' · Ch. '+topic.chapter);
      add(title,'strong','',topic.name);
      add(top,'span','topic-board-count',(index+1)+' of '+items.length);
      const track=add(top,'div','topic-board-track');
      track.setAttribute('aria-hidden','true');
      items.forEach((_,i)=>add(track,'i',i<=index?'lit':''));

      const stage=add(root,'div','topic-board-stage');
      const task=add(stage,'div','topic-board-task');
      const question=add(task,'h1','topic-board-prompt',item.prompt);
      window.ExamLayout?.preview(question);
      question.tabIndex=-1;
      if(item.code&&window.ExamLayout)window.ExamLayout.example(task,item.code,add,'topic-board-code');
      else if(item.code)add(task,'pre','topic-board-code',item.code);
      const choices=add(stage,'div','topic-board-choices');
      choices.setAttribute('role','group');
      choices.setAttribute('aria-label','Optional class vote');
      const controls=add(root,'div','topic-board-controls');
      const details=add(controls,'div','topic-board-details');
      details.setAttribute('role','status');
      details.setAttribute('aria-atomic','true');
      const label=add(details,'strong','','Class vote · Optional');
      const prompt='Select A, B or C to vote.';
      const note=add(details,'p','',prompt);
      let vote=-1,revealed=false;
      const active=()=>root.isConnected&&host.contains(root)&&root.contains(stage);
      const options=item.choices.map((value,i)=>{
        const option=button(choices,'topic-board-option','',()=>select(i));
        option.setAttribute('aria-pressed','false');
        option.setAttribute('aria-keyshortcuts',letters[i]);
        add(option,'span','topic-board-letter',letters[i]);
        const text=add(option,'span','topic-board-value',value);
        window.ExamLayout?.option(text,item.prompt);
        return option;
      });
      function select(i){
        if(!active()||revealed)return;
        vote=vote===i?-1:i;
        options.forEach((option,n)=>option.setAttribute('aria-pressed',String(n===vote)));
        label.textContent=vote<0?'Class vote · Optional':'Class vote · '+letters[vote];
        note.textContent=vote<0?prompt:'Select again to clear.';
      }
      const reveal=button(controls,'topic-board-action','Reveal answer',()=>{
        if(!active()||revealed)return;
        revealed=true;
        for(const option of options)option.disabled=true;
        const letter=letters[item.answer];
        options[item.answer].className+=' topic-board-key';
        controls.className+=' topic-board-solved';
        label.textContent='Answer '+letter+(vote<0?'':' · Class vote '+letters[vote]);
        note.textContent=item.why;
        reveal.remove();
        const next=index+1<items.length?index+1:0;
        action=button(controls,'topic-board-action',next?'Next question':'Start again',()=>{
          if(active())show(next);
        });
        action.setAttribute('aria-keyshortcuts','ArrowRight PageDown');
        action.focus({preventScroll:true});
        controls.scrollIntoView({block:'nearest',behavior:'instant'});
      });
      let action=reveal;
      action.setAttribute('aria-keyshortcuts','ArrowRight PageDown');
      // Keep presenter keys local to the board. Preserve normal page scrolling
      // on a short display when the content extends below the viewport.
      root.onkeydown=event=>{
        if(!active()||event.defaultPrevented||event.isComposing||event.ctrlKey||event.altKey||event.metaKey)return;
        const letter=letters.indexOf(event.key.toUpperCase());
        if(letter>=0&&!revealed){
          event.preventDefault();
          if(!event.repeat)select(letter);
        }else if(event.key==='ArrowRight'||(event.key==='PageDown'&&root.offsetHeight<=window.innerHeight)){
          event.preventDefault();
          if(!event.repeat)action.click();
        }
      };
      question.focus({preventScroll:true});
      root.scrollIntoView({block:'start',behavior:'instant'});
    }
    show(0);
  }
  return Object.freeze({mount});
})();

;
'use strict';

// Only the results of new questions belong in a learning profile. A teacher's
// suggestions are kept separately for the current signed-in tab.
window.ReviewSets=(()=>{
  const all=()=>[...window.RecapG11,...window.RecapG12];
  const validDay=n=>Number.isSafeInteger(n)&&n>=0&&n<3000000;
  const own=(o,k)=>o&&Object.hasOwn(o,k)?o[k]:undefined;
  function clean(state){
    const rows={},source=own(state,'topicRounds');
    if(!source||typeof source!=='object'||Array.isArray(source))return rows;
    for(const {id,items} of all()){
      const row=own(source,id);
      if(!row||!validDay(row.day)||!Number.isSafeInteger(row.index)||row.index<0||row.index>=items.length||
        !['first','corrected','retry'].includes(row.result)||![0,1,2].includes(row.step)||
        (row.result==='first')!==(row.step>0)||typeof row.missed!=='boolean'||
        (!row.missed&&row.result!=='first'))continue;
      const {index,day,result,step,missed}=row;
      rows[id]={index,day,result,step,missed};
      if(result==='first'&&Array.isArray(row.wins)&&row.wins.length<=3&&
         new Set(row.wins).size===row.wins.length&&row.wins.includes(index)&&
         row.wins.every(i=>Number.isInteger(i)&&i>=0&&i<items.length))rows[id].wins=row.wins.slice();
      if(missed&&Number.isInteger(row.lastMiss)&&row.lastMiss>=0&&row.lastMiss<items.length){
        rows[id].lastMiss=row.lastMiss;
      }
      if(missed){
        // Older profiles only know the last miss. A first try on another
        // question cannot tell us whether that earlier one was corrected.
        const pending=new Set();
        if(Array.isArray(row.pending)&&row.pending.length<=items.length){
          for(const i of row.pending)if(Number.isInteger(i)&&i>=0&&i<items.length)pending.add(i);
        }else if(result==='first'&&rows[id].lastMiss!==undefined){
          pending.add(rows[id].lastMiss);
        }
        if(result==='retry')pending.add(index);
        else pending.delete(index);
        if(pending.size||rows[id].lastMiss!==undefined)rows[id].pending=[...pending];
      }
    }
    return rows;
  }
  function record(state,items,results,day,save){
    if(!validDay(day)||!Array.isArray(results)||!results.length||results.length>3||
       items.length!==results.length||new Set(items.map(q=>q.id)).size!==items.length)return false;
    const next=clean(state);
    for(const [pos,q] of items.entries()){
      const r=results[pos],topic=all().find(t=>t.id===q.id);
      if(!topic||!r||q.id!==r.id||q.index!==r.index||!Number.isInteger(r.index)||
        !topic.items[r.index]||typeof r.first!=='boolean'||typeof r.correct!=='boolean'||(r.first&&!r.correct))return false;
      const prev=next[r.id],result=r.first?'first':r.correct?'corrected':'retry';
      const progress=prev&&prev.day<=day?prev.step:0;
      const step=!r.first?0:progress&&prev.day<day&&prev.index!==r.index?2:Math.max(1,progress);
      next[r.id]={index:r.index,day,result,step,missed:!r.first||!!prev?.missed};
      if(r.first){
        const wins=prev?.result==='first'&&prev.day<=day?prev.wins||[prev.index]:[];
        next[r.id].wins=[...wins.filter(i=>i!==r.index),r.index].slice(-3);
      }
      if(!r.first)next[r.id].lastMiss=r.index;
      else if(prev?.lastMiss!==undefined)next[r.id].lastMiss=prev.lastMiss;
      if(next[r.id].missed){
        const pending=new Set(prev?.pending);
        if(r.correct)pending.delete(r.index);
        else pending.add(r.index);
        next[r.id].pending=[...pending];
      }
    }
    return commit(state,next,save);
  }
  // An exact retry is a correction only. Keep the regular rotation, date
  // and first-try history, including a later result on another question.
  function retry(state,id,index,correct,save){
    const next=clean(state),row=own(next,id);
    if(typeof correct!=='boolean'||!row?.pending?.includes(index))return false;
    if(!correct)return true;
    row.pending=row.pending.filter(i=>i!==index);
    if(row.index===index)row.result='corrected';
    return commit(state,next,save);
  }
  function commit(state,next,save){
    const old=state.topicRounds;
    state.topicRounds=next;
    try{if(save())return true;}catch{}
    if(old===undefined)delete state.topicRounds;else state.topicRounds=old;
    return false;
  }
  function status(row,day){
    if(!row)return 'New';
    if(row.pending?.length)return 'See Mistakes';
    if(row.wins?.length===3)return 'Mastered';
    if(row.result==='retry')return 'Retry';
    if(row.step===2&&row.day+7<=day)return 'Week check';
    if(row.step===2)return '2 days correct';
    if(row.day<day)return 'Ready';
    return row.result==='corrected'?'Corrected':'Check tomorrow';
  }
  function select(bank,rows,day){
    // A fresh miss comes first. Move checks already passed today out of the
    // way, giving new topics a chance before extra practice.
    function priority(r){
      if(!r)return 3;
      if(r.result==='retry')return 0;
      if(r.day<day&&r.step<2)return 1;
      if(r.step===2&&r.day+7<=day)return 2;
      return r.step===2?5:4;
    }
    return bank.filter(t=>{
      const r=rows[t.id];
      return !r||r.result==='retry'||(r.wins?.length!==3&&r.day+(r.step===2?7:1)<=day);
    }).sort((a,b)=>priority(rows[a.id])-priority(rows[b.id])||
      (rows[a.id]?.day??0)-(rows[b.id]?.day??0)).slice(0,3);
  }
  function ready(state,day,course){
    const bank=course==='g12'?window.RecapG12:window.RecapG11;
    const rows=clean(state);
    const due=bank.filter(t=>{
      const row=rows[t.id];
      return row&&row.wins?.length!==3&&row.day+(row.step===2?7:1)<=day;
    });
    if(!due.length)return null;
    const batch=select(due,rows,day);
    const first=batch[0];
    const dates=batch.map(t=>rows[t.id].day+(rows[t.id].step===2?7:1));
    const signature=batch.map(t=>t.id+'.'+rows[t.id].day+'.'+rows[t.id].index).join('/');
    return {type:'topic',due:Math.min(...dates),item:{id:signature,topics:batch.map(t=>t.id)},
      name:(course==='g12'?'Paper 3':'Paper 2')+(batch.every(t=>rows[t.id].step===2)?' · Week check':' · Topic review'),
      label:batch.length===1?'Revisit '+first.name:'Revisit '+batch.length+' topics'};
  }
  function outcome(before,after,items,day){
    if(items.some(t=>after[t.id]?.wins?.length===3))return 'Three different questions correct on the first try. Mastered topics leave suggestions.';
    const twice=items.filter(t=>after[t.id]?.step===2&&before[t.id]?.step===1);
    const kept=items.filter(t=>after[t.id]?.step===2&&before[t.id]?.step===2&&before[t.id].day+7<=day);
    if(kept.length)return kept.length===1?'Correct a week later · '+kept[0].topic:
      'Correct a week later in '+kept.length+' topics.';
    if(twice.length)return twice.length===1?'First try on two days · '+twice[0].topic:
      'First try on two days in '+twice.length+' topics.';
    if(items.some(t=>after[t.id]?.result==='retry'))return 'Open Mistakes to retry the same question.';
    if(items.some(t=>after[t.id]?.step<2))return 'Try a different question tomorrow to check what stuck.';
    return 'Next check in a week.';
  }
  function questions(topics,rows){
    return topics.map(({id,name,items,start})=>{
      const index=rows[id]?(rows[id].index+1)%items.length:start??0;
      return {...items[index],choices:items[index].choices.slice(),topic:name,id,index};
    });
  }
  function misses(state){
    const rows=clean(state);
    return all().filter(t=>rows[t.id]?.missed)
      .flatMap(({id,name,items})=>{
        const {pending,lastMiss,index,result}=rows[id];
        if(pending?.length)return pending.map(i=>({id,name,index:i,question:items[i],correct:false}));
        const i=lastMiss??(result==='corrected'?index:undefined);
        return i===undefined?[]:[{id,name,index:i,question:items[i],correct:true}];
      })
      .sort((a,b)=>a.correct-b.correct);
  }
  return Object.freeze({all,clean,record,retry,questions,status,select,ready,outcome,misses});
})();

;
'use strict';

window.RecapRound=(()=>{
  function mount(panel,{add,button,items,exit,finish,title,share,outcome,backLabel='Back to review',correction=false}){
    panel.replaceChildren();
    const root=add(panel,'div','recap-round');
    let closed=false,completed=false;
    const active=()=>!closed&&root.isConnected&&panel.contains(root);
    function leave(){
      if(!active())return;
      closed=true;
      exit();
    }
    const bar=add(root,'div','case-bar');
    const back=button(bar,'exit',backLabel==='Back to review'?'‹ Review':'‹ '+backLabel.replace(/^Back to /,''),leave);
    add(bar,'strong','',title);
    if(!items.length){
      add(root,'p','case-stats','No questions available for this round.');
      return;
    }
    const results=items.map(({id,index})=>({id,index,first:false,correct:false}));
    const copyResults=()=>results.map(r=>({...r}));
    const missed=[];
    const progress=add(root,'div','case-progress');
    progress.setAttribute('aria-hidden','true');
    const segments=items.map(()=>add(progress,'i',''));
    const stage=add(root,'div','case-stage');

    function offerShare(){
      const area=add(stage,'div','recap-round-share');
      const status=add(area,'p','recap-share-status','Optional · Share today’s date, topics and results (first try, corrected or retry). No answers or history.');
      status.setAttribute('role','status');
      const send=button(area,'recap-share-button','Share with teacher',async()=>{
        if(!active()||send.disabled)return;
        send.disabled=true;
        send.textContent='Sharing…';
        try{
          await share(copyResults());
        }catch(error){
          if(!active())return;
          if(error?.code==='round-closed'){
            send.remove();
            status.textContent='Sharing closed at midnight in Shanghai. Your practice result is saved.';
            return;
          }
          status.textContent='Could not confirm delivery. You can leave or resend just this round’s topics and results.';
          send.textContent='Try sharing again';
          send.disabled=false;
          return;
        }
        if(!active())return;
        send.remove();
        status.textContent='Shared with your teacher.';
      });
    }

    function summary(){
      completed=true;
      back.hidden=true;
      let saved=false;
      try{saved=finish(copyResults())===true;}catch{}
      if(!active())return;
      const block=add(stage,'section','recap-round-summary');
      add(block,'h3','','Round complete');
      if(!correction){
        const counts=add(block,'div','recap-round-counts');
        const first=results.filter(r=>r.first).length;
        const retry=results.filter(r=>!r.correct).length;
        for(const [label,n] of [['First try',first],['Corrected',items.length-first-retry],['Retry',retry]]){
          const cell=add(counts,'div','');
          add(cell,'strong','',String(n));
          add(cell,'span','',label);
        }
      }
      if(!saved){
        const warning=add(block,'p','error','Could not save this round on this device.');
        warning.setAttribute('role','status');
      }else if(typeof outcome==='function'){
        let message;
        try{message=outcome();}catch{}
        if(typeof message==='string'&&message.trim())add(block,'p','recap-round-outcome',message.trim());
      }
      button(stage,'primary',backLabel,leave);
      if(!correction&&saved&&typeof share==='function')offerShare();
    }

    function show(position,retry=false){
      if(!active()||completed)return;
      stage.replaceChildren();
      const slot=retry?missed[position]:position;
      const item=items[slot];
      const total=retry?missed.length:items.length;
      const meta=add(stage,'div','case-meta');
      add(meta,'span','eyebrow',item.topic);
      add(meta,'span','',(retry?'Retry ':'')+(position+1)+' of '+total);
      segments[slot].className='current';
      const prompt=add(stage,'h2','case-prompt',item.prompt);
      window.ExamLayout?.preview(prompt);
      prompt.tabIndex=-1;
      if(item.code){
        if(window.ExamLayout)window.ExamLayout.example(stage,item.code,add);
        else add(stage,'pre','recap-round-code',item.code);
      }
      const hint=retry?add(stage,'div','recap-round-tip'):null;
      if(hint){
        add(hint,'strong','','Tip');
        add(hint,'span','',item.tip);
      }
      const form=add(stage,'form','case-form');
      const group=add(form,'fieldset','case-choices');
      add(group,'legend','exam-legend','Tick (✓) one box.');
      const options=add(group,'div','case-options');
      // Rotate every answer on the second attempt. Keep the original indices
      // for scoring, even when several items cover the same topic.
      const order=retry?(slot%2?[2,0,1]:[1,2,0]):[0,1,2];
      const radios=order.map((choice,i)=>{
        const label=add(options,'label','case-option');
        const radio=add(label,'input','');
        radio.type='radio';
        radio.name='answer';
        radio.value=String(i);
        radio.required=true;
        radio.onchange=()=>{if(radio.checked)check.disabled=false;};
        add(label,'span','case-token exam-tick').setAttribute('aria-hidden','true');
        const text=add(label,'span','case-choice-text',item.choices[choice]);
        window.ExamLayout?.option(text,item.prompt);
        return radio;
      });
      const check=add(form,'button','primary','Check answer');
      check.type='submit';
      check.disabled=true;
      form.onsubmit=event=>{
        event.preventDefault();
        if(!active()||completed||!form.isConnected||check.disabled)return;
        const selected=order[radios.findIndex(r=>r.checked)];
        if(selected===undefined)return;
        check.disabled=true;
        const correct=selected===item.answer;
        const result=results[slot];
        result.correct=correct;
        if(!retry){
          result.first=correct&&!correction;
          if(!correct)missed.push(slot);
        }
        segments[slot].className=correct?'lit':'missed';
        hint?.remove();
        form.remove();
        const feedback=add(stage,'div','feedback '+(correct?'yes':'no'));
        feedback.tabIndex=-1;
        add(feedback,'strong','',correct?(retry?'Corrected':'Correct'):(retry?'Keep practising':'Try again at the end'));
        if(!correct){
          const pick=add(feedback,'p','recap-round-pick','You chose · '+item.choices[selected]);
          window.ExamLayout?.option(pick,item.prompt);
        }
        const key=add(feedback,'p','recap-round-answer',(correct?'':'Answer · ')+item.choices[item.answer]);
        window.ExamLayout?.option(key,item.prompt);
        add(feedback,'p','recap-round-why',item.why);
        const next=position+1<total;
        if(next||(!retry&&missed.length)){
          const advance=button(stage,'primary',next?'Next question':'Retry missed questions',()=>{
            if(!advance.isConnected||advance.disabled)return;
            advance.disabled=true;
            if(next)show(position+1,retry);
            else show(0,true);
          });
        }else summary();
        if(active())feedback.focus();
      };
      prompt.focus();
    }
    show(0);
  }
  return Object.freeze({mount});
})();

;
'use strict';

window.TopicReview=(()=>{
  const engine=window.ReviewSets;
  const chooseBank=(state,cloud)=> (cloud?cloud.g12:state.chapter===3)?window.RecapG12:window.RecapG11;
  function mount(host,api){
    const {state,add,button,cloud,save,exit,day,fromBook,topic,fromToday,followUp}=api;
    const root=add(host,'section','lesson case-panel recap-panel');
    const bank=chooseBank(state,cloud);
    const school=bank===window.RecapG12?'G12 · Paper 3':'G11 · Paper 2';
    const code=cloud?.code;
    const teacherSet=picks=>picks.map(({topic,start})=>({...bank[topic],start}));
    const alive=()=>root.isConnected&&(!cloud||cloud.code===code);
    let assigned,custom,current=0;
    function clear(){
      root.replaceChildren();current++;
      window.scrollTo(0,0);
    }
    function launch(selection){
      if(!alive()||!selection.length)return;
      const rows=engine.clean(state),items=engine.questions(selection,rows);
      clear();
      const round=current;
      let finished=false,stamp,outcome;
      const share=cloud?.shareTopics&&items.every(q=>bank.some(t=>t.id===q.id))?async results=>{
        if(!alive()||round!==current)throw Error('This round is no longer open.');
        if(stamp!==day())throw Object.assign(Error('Day changed.'),{code:'round-closed'});
        const report=results.map(r=>({id:r.id,result:r.first?'first':r.correct?'corrected':'retry'}));
        await cloud.shareTopics(stamp,report);
      }:undefined;
      window.RecapRound.mount(root,{add,button,items,title:'Topic review',share,
        backLabel:fromToday?'Back to Today':undefined,
        outcome:()=>outcome,
        exit:()=>{if(round===current){if(fromToday)exit();else show();}},
        finish:results=>{
          if(finished||!alive()||round!==current)return false;
          finished=true;
          stamp=day();
          if(!engine.record(state,items,results,stamp,save))return false;
          outcome=engine.outcome(rows,engine.clean(state),items,stamp);
          return true;
        }
      });
    }
    function show(){
      if(!alive())return;
      clear();
      const view=add(root,'div','topic-plan');
      const top=add(view,'div','case-bar');
      button(top,'exit',fromToday?'‹ Today':fromBook?'‹ Mistakes':'‹ Practice',exit);
      add(top,'small','',school);
      const title=add(view,'h1','','Topic review');
      title.tabIndex=-1;title.focus({preventScroll:true});
      const rows=engine.clean(state),today=day();
      const selection=custom||assigned||engine.select(bank,rows,today);
      const mode=custom?'Your selection':assigned?'From your teacher':'Suggested for you';
      const card=add(view,'section','topic-set');
      const header=add(card,'div','topic-set-head');
      add(header,'h2','',mode);
      add(header,'span','',selection.length===1?'1 question':selection.length+' questions');
      const list=add(card,'ol','topic-path');
      for(const [pos,t] of selection.entries()){
        const status=engine.status(rows[t.id],today);
        const item=add(list,'li','');
        const number=add(item,'span','topic-number',String(pos+1));
        number.setAttribute('aria-hidden','true');
        add(item,'strong','',t.name);
        const label=add(item,'small','',status);
        if(status==='See Mistakes')label.dataset.stage='Retry';
        else if(['Retry','Ready','Corrected','2 days correct'].includes(status))label.dataset.stage=status;
      }
      if(selection.length)button(card,'primary topic-start','Start review',()=>launch(selection));
      else add(card,'p','','No new or due topics. Choose one below to practise again.');
      add(view,'p','topic-note','Get three different questions right on the first try to retire a topic from suggestions.');
      const picker=add(view,'details','topic-switch');
      add(picker,'summary','','Choose topics');
      const form=add(picker,'form','topic-picker');
      const select=add(form,'fieldset','');
      const legend=add(select,'legend','','Choose up to three');
      const choices=bank.map(t=>{
        const item=add(select,'label','');
        const box=add(item,'input','');
        box.type='checkbox';box.checked=selection.some(item=>item.id===t.id);
        add(item,'span','',t.name);add(item,'small','','Ch. '+t.chapter);
        return {t,box};
      });
      const submit=add(form,'button','primary','Use these topics');
      submit.type='submit';
      const selected=()=>choices.filter(c=>c.box.checked).map(c=>c.t);
      const update=()=>{
        const n=selected().length;
        legend.textContent=n===3?'3 selected · Untick one to change it':'Choose up to three · '+n+' selected';
        submit.disabled=!n||n>3;
        for(const {box} of choices)box.disabled=!box.checked&&n>=3;
      };
      form.onchange=update;
      form.onsubmit=e=>{
        e.preventDefault();
        if(!alive()||!form.isConnected||submit.disabled)return;
        const topics=selected();
        if(!topics.length||topics.length>3)return;
        custom=topics;show();
      };
      update();
      if(custom)button(form,'lab-link',assigned?'Restore teacher set':'Restore suggestions',()=>{custom=null;show();});
      if(!cloud){
        if(window.ClassCloud)add(view,'p','topic-note','Have a review code? Sign in with your class account to use it.');
        return;
      }
      const details=add(view,'details','topic-switch topic-invite');
      add(details,'summary','',assigned?'Manage review code':'Use a review code');
      picker.ontoggle=()=>{if(picker.open)details.open=false;};
      details.ontoggle=()=>{if(details.open)picker.open=false;};
      const accept=add(details,'form','topic-code');
      accept.autocomplete='off';
      const label=add(accept,'label','','Paste your teacher’s review code');
      const input=add(label,'input','');
      input.type='text';input.maxLength=40;input.placeholder='R1-…';input.spellcheck=false;
      input.autocomplete='off';input.setAttribute('autocapitalize','characters');
      const note=add(accept,'p','topic-note','This set stays in this tab until you sign out. Only your new practice results sync.');
      note.id='topic-local';input.setAttribute('aria-describedby',note.id);
      const message=add(accept,'p','error');
      message.setAttribute('role','alert');
      const apply=add(accept,'button','primary','Use review code');apply.type='submit';
      if(assigned)button(accept,'lab-link','Forget this code',async()=>{
        if(apply.disabled||!alive())return;
        try{await cloud.reviewCode(null);assigned=null;custom=null;show();}
        catch{message.textContent='Could not clear this code. Sign out to close the session.';}
      });
      input.oninput=()=>{message.textContent='';};
      accept.onsubmit=async event=>{
        event.preventDefault();
        if(!alive()||!accept.isConnected||apply.disabled)return;
        apply.disabled=input.disabled=true;
        try{
          const ids=await cloud.reviewCode(input.value);
          if(!alive()||!accept.isConnected)return;
          assigned=teacherSet(ids);custom=null;show();
        }catch{
          message.textContent='Check the review code and make sure you signed in with the right account.';
          input.disabled=apply.disabled=false;input.focus();
        }
      };
    }
    // A correction in Mistakes must use the precise item. It never enters
    // the optional topic report or counts as a fresh first try.
    if(fromBook&&Number.isInteger(topic?.index)){
      const miss=engine.misses(state).find(m=>!m.correct&&m.id===topic.id&&m.index===topic.index);
      if(!miss)return exit();
      const {id,index,question,name}=miss;
      let resolved=false;
      window.RecapRound.mount(root,{add,button,items:[{...question,id,index,topic:name}],
        title:'Retry this question',backLabel:'Back to Mistakes',exit,correction:true,
        finish:([r])=>{
          if(!alive()||r?.id!==id||r.index!==index)return false;
          resolved=r.correct;
          return engine.retry(state,id,index,resolved,save);
        },
        outcome:()=>resolved?'Question corrected. Your topic schedule stays the same.':
          'This question is still in Mistakes.'
      });
      return;
    }
    const retry=topic&&engine.all().find(t=>t.id===topic);
    const load=async()=>{
      if(fromToday&&followUp?.length){
        const list=followUp.map(id=>bank.find(t=>t.id===id));
        if(list.every(Boolean)&&list.length<=3)return launch(list);
      }
      if(cloud)try{
        const ids=await cloud.reviewCode();
        if(ids)assigned=teacherSet(ids);
      }catch{}
      if(!alive())return;
      if(retry)launch([retry]);else show();
    };
    load();
  }
  function entry(host,{add,button,open}){
    const tile=button(host,'topic-entry','',()=>open());
    const copy=add(tile,'span','');
    add(copy,'strong','','Topic review');
    add(copy,'small','',window.ClassCloud?'Choose a topic or use a review code':'Pick up to three topics');
    add(tile,'i','lab-chevron').setAttribute('aria-hidden','true');
  }
  function mistakes(host,rows,{add,button,open}){
    if(!rows.length)return;
    const group=add(host,'details','book-group topic-misses');
    const n=rows.filter(r=>!r.correct).length;
    group.open=n>0;
    add(group,'summary','',n?'Topic review · '+n+' to check':'Topic review · No pending questions');
    for(const item of rows){
      const row=add(group,'article','mistake');
      const line=add(row,'div','book-line'),text=add(line,'div','');
      add(text,'strong','',item.name+' · Q'+(item.index+1));
      add(text,'span','book-date',item.correct?'Corrected':'Check this question');
      button(line,'small-btn',item.correct?'Topic practice':'Retry',()=>
        open(item.correct?item.id:{id:item.id,index:item.index})).dataset.retryTopic=item.id;
      const q=item.question;
      if(q){
        const why=add(row,'details','topic-original');
        add(why,'summary','','Question and explanation');
        const prompt=add(why,'p','',q.prompt);
        window.ExamLayout?.preview(prompt);
        if(q.code&&window.ExamLayout)window.ExamLayout.example(why,q.code,add);
        else if(q.code)add(why,'pre','recap-round-code',q.code);
        const key=add(why,'strong','','Answer · '+q.choices[q.answer]);
        window.ExamLayout?.option(key,q.prompt);
        add(why,'p','solution',q.why);
        if(!item.correct)button(why,'small-btn','Topic practice',()=>open(item.id));
      }
    }
  }
  return Object.freeze({mount,entry,mistakes});
})();

;
'use strict';
// A private channel and a new opaque-origin worker per run. Only static
// runtime bytes cross the network. The application never evaluates a program.
window.PythonPractice=(()=>{
  let runtime=null;
  async function run(source,tests,signal,status){
    if(!window.DecompressionStream||!window.WebAssembly)throw Error('Open this exercise in a current browser with WebAssembly enabled.');
    if(source.length>24000||!source.trim())throw Error('Enter between 1 and 24,000 characters.');
    if(!runtime){
      status('Loading Python · 5.5 MB');
      const file=await fetch('./python-0295.bin',{credentials:'omit',signal});
      if(!file.ok)throw Error('Could not load Python. Check your connection and try again.');
      const bundle=await file.arrayBuffer();
      if(bundle.byteLength!==5459728)throw Error('Incomplete Python download. Reload and try again.');
      runtime=bundle;
    }
    if(signal.aborted)throw Error('Stopped');
    status('Starting Python…');
    return new Promise((resolve,reject)=>{
      const channel=new MessageChannel(),host=document.createElement('iframe');
      let timer,finished=false;
      const stop=()=>end('Stopped');
      function end(error,result){
        if(finished)return;
        finished=true;
        clearTimeout(timer);
        signal.removeEventListener('abort',stop);
        channel.port1.close();host.remove();
        if(error)reject(Error(error));else resolve(result);
      }
      signal.addEventListener('abort',stop,{once:true});
      host.setAttribute('sandbox','allow-scripts');
      host.hidden=true;
      host.title='Isolated Python worker';
      host.onload=()=>{
        if(finished)return;
        host.contentWindow.postMessage({bundle:runtime,job:{source,tests}},'*',[channel.port2]);
      };
      channel.port1.onmessage=({data})=>{
        if(data.kind==='start'){
          clearTimeout(timer);
          timer=setTimeout(()=>end('Time limit reached. Check for a loop that never ends.'),3500);
          status(tests.length?'Checking your code…':'Running your code…');
        }else if(data.kind==='done')end(null,data.result);
        else end('Python could not start. Reload the page or try another browser.');
      };
      timer=setTimeout(()=>end('Python took too long to start. Please try again.'),20000);
      host.src='./python-runner.html?v=e333818bf233';
      document.body.append(host);
    });
  }
  return {run};
})();

;
window.OOPTasks = [
  {
    "id": "constructor",
    "title": "Build a library book",
    "skill": "Constructor and getters",
    "brief": "Complete the Book class for a school library. Each object represents one edition of a book.",
    "requirements": [
      "In Book(title, year), store the title as a string in self.__title and the year as an integer in self.__year. Use these exact names.",
      "Return the title from get_title() and the year from get_year(). Keep each book’s data separate.",
      "Make label() return one string with the title, a space and the year in parentheses."
    ],
    "starter": "class Book:\n    def __init__(self, title, year):\n        # Use two leading underscores.\n        # TODO Store both values.\n        pass\n\n    def get_title(self):\n        # TODO Return the title.\n        pass\n\n    def get_year(self):\n        # TODO Return the year.\n        pass\n\n    def label(self):\n        # TODO Return the label.\n        pass\n",
    "hint": "In the constructor, self refers to the new book. Assign each parameter to a field on self so other methods can use it.",
    "example": "book = Book(\"Moon Atlas\", 2024)\nbook.get_title()  # \"Moon Atlas\"\nbook.get_year()   # 2024\nbook.label()      # \"Moon Atlas (2024)\"",
    "tests": [
      {
        "name": "Private fields",
        "code": "book = Book(\"Shore Birds\", 2017)\nother = Book(\"Field Notes\", 2022)\nassert getattr(book, \"_Book__title\", None) == \"Shore Birds\", \"Store the title in self.__title on each book.\"\nyear = getattr(book, \"_Book__year\", None)\nassert isinstance(year, int) and year == 2017, \"Store the year as an integer in self.__year.\"",
        "hint": "Use exactly two leading underscores on each field. Python changes these names internally when it builds the class."
      },
      {
        "name": "Title getter",
        "code": "book = Book(\"An Ocean of Stars\", 2019)\nassert book.get_title() == \"An Ocean of Stars\", \"get_title() should return the original title, including spaces.\"",
        "hint": "Return the value you stored on self. Printing it does not give the caller a value."
      },
      {
        "name": "Year getter",
        "code": "book = Book(\"Street Trees\", 1984)\nyear = book.get_year()\nassert isinstance(year, int) and year == 1984, \"get_year() should return the integer 1984.\"",
        "hint": "Keep the year as an integer. Convert it to text only when you build the label."
      },
      {
        "name": "Independent books",
        "code": "first = Book(\"Tides\", 2008)\nsecond = Book(\"Orbits\", 2020)\nassert (first.get_title(), first.get_year()) == (\"Tides\", 2008), \"The first book lost its data after another book was created.\"\nassert (second.get_title(), second.get_year()) == (\"Orbits\", 2020), \"The second book should keep its own details.\"",
        "hint": "Store the two fields on self inside __init__. A shared class variable can be overwritten when you create another book."
      },
      {
        "name": "Catalogue label",
        "code": "atlas = Book(\"World Maps\", 2018)\nguide = Book(\"Glaciers\", 2025)\nassert atlas.label() == \"World Maps (2018)\", \"The first label should still use World Maps and 2018.\"\nassert guide.label() == \"Glaciers (2025)\", \"Use one space before the opening parenthesis and keep this book’s own values.\"",
        "hint": "Combine the title and year into one string. Check the space and both parentheses against the example."
      }
    ]
  },
  {
    "id": "setter",
    "title": "Track reading progress",
    "skill": "Validated setters and state",
    "brief": "Complete the ReadingLog class. It saves the reader’s current page and rejects invalid page numbers.",
    "requirements": [
      "ReadingLog(pages) takes the total number of pages as a positive integer. Start at page 0. Make get_page() return the saved page.",
      "For set_page(page), accept integers from 0 to pages, including both limits. Save the page and return True. The reader can move backwards.",
      "For any other integer, return False and keep the saved page unchanged.",
      "pages_left() returns the total pages minus the saved page."
    ],
    "starter": "class ReadingLog:\n    def __init__(self, pages):\n        # TODO Set the length and page.\n        pass\n\n    def get_page(self):\n        # TODO Return the page.\n        pass\n\n    def set_page(self, page):\n        # TODO Check the new page.\n        pass\n\n    def pages_left(self):\n        # TODO Find the pages left.\n        pass\n",
    "hint": "Check both limits before assigning a new value. A rejected update should leave the current state untouched.",
    "example": "log = ReadingLog(80)\nlog.set_page(30)  # True\nlog.set_page(81)  # False\nlog.get_page()    # 30\nlog.pages_left()  # 50",
    "tests": [
      {
        "name": "Starting page",
        "code": "assert ReadingLog(75).get_page() == 0, \"A new reading log should start on page 0.\"",
        "hint": "Initialise a separate bookmark in the constructor. The book length and starting page have different roles."
      },
      {
        "name": "Moving the bookmark",
        "code": "log = ReadingLog(120)\nassert log.set_page(42) is True, \"Saving page 42 should return True.\"\nassert log.get_page() == 42, \"Save the new page on this reading log.\"\nanother = ReadingLog(12)\nassert log.get_page() == 42, \"Opening a second book should leave the first bookmark on page 42.\"\nassert log.set_page(9) is True, \"Moving back from page 42 to page 9 should return True.\"\nassert log.get_page() == 9, \"After moving back, the saved page should be 9.\"",
        "hint": "Keep a separate bookmark on each log. A reader can move backwards as well as forwards."
      },
      {
        "name": "Both endpoints",
        "code": "log = ReadingLog(16)\nassert log.set_page(16) is True, \"The last page must be allowed.\"\nassert log.get_page() == 16, \"Save the final page when the reader reaches it.\"\nassert log.set_page(0) is True, \"Page 0 is a valid bookmark.\"\nassert log.get_page() == 0, \"Saving page 0 should reset the bookmark.\"",
        "hint": "Both limits are inclusive. Check what your comparisons do when the new value equals either limit."
      },
      {
        "name": "Rejected changes",
        "code": "log = ReadingLog(22)\nlog.set_page(8)\nassert log.set_page(-1) is False, \"A negative page must return False.\"\nassert log.get_page() == 8, \"A negative page must leave page 8 saved.\"\nassert log.set_page(23) is False, \"A page beyond the end must return False.\"\nassert log.get_page() == 8, \"A page beyond the end must leave page 8 saved.\"\nassert log.set_page(2) is True, \"Rejecting a page should still allow later valid changes.\"\nassert log.get_page() == 2, \"Save the next valid page after an invalid attempt.\"",
        "hint": "Move the assignment into the valid branch. On rejection, return False without resetting the bookmark."
      },
      {
        "name": "Remaining pages",
        "code": "log = ReadingLog(45)\nassert log.pages_left() == 45, \"All 45 pages should remain at the start.\"\nlog.set_page(11)\nassert log.pages_left() == 34, \"After page 11, 34 of 45 pages remain.\"\nlog.set_page(45)\nassert log.pages_left() == 0, \"No pages remain after the final page.\"\nlog.set_page(7)\nassert log.pages_left() == 38, \"Moving back to page 7 leaves 38 pages, even after finishing the book.\"",
        "hint": "Use the current page each time pages_left() runs so updates are reflected immediately."
      }
    ]
  },
  {
    "id": "collection",
    "title": "Search magazine issues",
    "skill": "Lists of objects",
    "brief": "The magazine archive keeps Issue objects in arrival order. Use the supplied class to search the list without rearranging it.",
    "requirements": [
      "count_since(issues, year) returns the number of issues published in that year or later.",
      "newest(issues) returns the original Issue with the highest year. For a tie, return the first one in the list.",
      "For an empty list, return 0 from count_since() and None from newest().",
      "Keep the original list and all its objects in their existing order."
    ],
    "starter": "class Issue:\n    def __init__(self, year):\n        self.__year = year\n\n    def get_year(self):\n        return self.__year\n\n\ndef count_since(issues, year):\n    # TODO Count all qualifying objects.\n    pass\n\n\ndef newest(issues):\n    # TODO Return an object from the list, or None.\n    pass\n",
    "hint": "Keep a reference to the best issue seen so far. Replace it only when a strictly newer year appears.",
    "example": "a = Issue(2018)\nb = Issue(2022)\nc = Issue(2022)\ncount_since([a, b, c], 2022)  # 2\nnewest([a, b, c]) is b         # True",
    "tests": [
      {
        "name": "Count from a year",
        "code": "issues = [Issue(2021), Issue(2019), Issue(2021), Issue(2024)]\nassert count_since(issues, 2021) == 3, \"Both 2021 issues and the 2024 issue should count.\"\nassert count_since(issues, 2025) == 0, \"No issue reaches 2025.\"\nassert count_since([Issue(2020)], 2018) == 1, \"An issue published after the threshold counts even when no issue matches it exactly.\"",
        "hint": "Call get_year() on each issue and include every year equal to the threshold. Count repeated years separately."
      },
      {
        "name": "Newest object",
        "code": "latest = Issue(2023)\nissues = [Issue(2019), latest, Issue(2008)]\nassert newest(issues) is latest, \"Return the 2023 Issue object from the middle of the list.\"\nassert newest([latest, Issue(2008)]) is latest, \"A newer issue can already be at the start.\"\nassert newest([Issue(2008), latest]) is latest, \"Include the final element in the search.\"\nassert newest([latest]) is latest, \"An archive with one issue should return that issue.\"",
        "hint": "Use the first issue as a candidate, compare every remaining year and return the original object."
      },
      {
        "name": "First in a tie",
        "code": "first = Issue(2020)\nother = Issue(2020)\nassert newest([Issue(2013), first, other]) is first, \"Two issues share 2020. Keep the first of the two.\"",
        "hint": "An equal year should leave the current winner unchanged."
      },
      {
        "name": "Empty archive",
        "code": "assert count_since([], 2020) == 0, \"An empty archive should have a count of 0.\"\nassert newest([]) is None, \"An empty archive has no newest issue. Return None.\"",
        "hint": "Handle the empty list before reading its first element. A counter can start at zero."
      },
      {
        "name": "Arrival order",
        "code": "original = [Issue(2015), Issue(2023), Issue(1999)]\nitems = original[:]\nassert count_since(items, 2010) == 2, \"The two later issues should count.\"\nassert items == original, \"Counting changed the arrival order.\"\nassert newest(items) is original[1], \"The second issue should be returned.\"\nassert items == original, \"Searching changed the arrival order.\"",
        "hint": "Use a loop or search a separate copy. Sorting the supplied list in place loses the archive order."
      }
    ]
  },
  {
    "id": "aggregation",
    "title": "Share articles between lists",
    "skill": "Aggregation",
    "brief": "Two reading groups can recommend the same Article. When an editor revises its reading time, every list containing it should reflect the change.",
    "requirements": [
      "Create an empty ReadingList() with its own collection of articles.",
      "add(article) appends the supplied object. The same article may appear more than once.",
      "at(index) returns the original Article at that position. Indices start at 0 and are always valid.",
      "total_minutes() sums the current reading times of all entries. Return 0 for an empty list."
    ],
    "starter": "class Article:\n    def __init__(self, minutes):\n        self.__minutes = minutes\n\n    def get_minutes(self):\n        return self.__minutes\n\n    def set_minutes(self, minutes):\n        self.__minutes = minutes\n\n\nclass ReadingList:\n    def __init__(self):\n        # TODO Give this group its own empty list.\n        pass\n\n    def add(self, article):\n        # TODO Keep the supplied object.\n        pass\n\n    def at(self, index):\n        # TODO Return the object at this position.\n        pass\n\n    def total_minutes(self):\n        # TODO Use each article's current reading time.\n        pass\n",
    "hint": "An Article can exist outside the ReadingList. Store a reference to it and read its minutes when someone requests the total.",
    "example": "story = Article(8)\ngroup = ReadingList()\ngroup.add(story)\ngroup.at(0) is story    # True\nstory.set_minutes(10)\ngroup.total_minutes()   # 10",
    "tests": [
      {
        "name": "Empty list",
        "code": "assert ReadingList().total_minutes() == 0, \"A new reading list should total 0 minutes.\"",
        "hint": "Start the running total at zero so it works even when the loop visits no articles."
      },
      {
        "name": "Original objects",
        "code": "short = Article(4)\nlong = Article(11)\ngroup = ReadingList()\ngroup.add(long)\ngroup.add(short)\nassert group.at(0) is long, \"Position 0 must refer to the first Article supplied.\"\nassert group.at(1) is short, \"Position 1 must refer to the second Article supplied.\"\ngroup.add(long)\nassert group.at(2) is long, \"The repeated article should also be at position 2.\"",
        "hint": "Append the supplied Article and return that same object when asked for its index."
      },
      {
        "name": "Repeated entries",
        "code": "story = Article(5)\ngroup = ReadingList()\ngroup.add(story)\ngroup.add(Article(7))\ngroup.add(story)\nassert group.total_minutes() == 17, \"Count all three entries, including both copies of the 5-minute entry.\"",
        "hint": "Visit each list position in turn. A set or a duplicate check would discard a valid second entry."
      },
      {
        "name": "Revised times",
        "code": "story = Article(9)\ngroup = ReadingList()\ngroup.add(story)\ngroup.add(Article(6))\nassert group.total_minutes() == 15, \"Before the edit the two articles take 9 and 6 minutes.\"\nstory.set_minutes(3)\nassert group.total_minutes() == 9, \"The revised article takes 3 minutes. With the other 6, the total should be 9.\"",
        "hint": "Read each article’s current minutes whenever a total is requested. An earlier total can become stale."
      },
      {
        "name": "Shared article, separate lists",
        "code": "shared = Article(5)\na = ReadingList()\nb = ReadingList()\na.add(shared)\na.add(Article(2))\nb.add(shared)\nshared.set_minutes(7)\nassert a.total_minutes() == 9, \"Group A has the revised article plus a 2-minute article.\"\nassert b.total_minutes() == 7, \"Group B should see the edit but no extra article.\"",
        "hint": "Create a fresh collection in each constructor. Two lists can still hold a reference to the same Article."
      }
    ]
  },
  {
    "id": "inheritance",
    "title": "Add digital editions",
    "skill": "Inheritance and super",
    "brief": "Every LibraryItem has a catalogue code. An EBook also needs its download size. Reuse the supplied parent class for the code.",
    "requirements": [
      "Make EBook inherit from LibraryItem. Its constructor receives a string code and a positive integer size_kb.",
      "Call super().__init__(code) once to initialise the parent. Keep get_code() working for each edition.",
      "Store the size on the object and return it from get_size_kb().",
      "fits(free_kb) returns True when the entire download fits, including an exact fit. Otherwise return False."
    ],
    "starter": "class LibraryItem:\n    def __init__(self, code):\n        self.__code = code\n\n    def get_code(self):\n        return self.__code\n\n\n# TODO Change the next line to inherit from LibraryItem.\nclass EBook:\n    def __init__(self, code, size_kb):\n        # TODO Set up the parent and store the download size.\n        pass\n\n    def get_size_kb(self):\n        # TODO Return the size in kilobytes.\n        pass\n\n    def fits(self, free_kb):\n        # TODO Compare the size with the available space.\n        pass\n",
    "hint": "Let the parent constructor handle its own private code. Your subclass only needs to store the extra field.",
    "example": "guide = EBook(\"A17\", 240)\nguide.get_code()     # \"A17\"\nguide.get_size_kb()  # 240\nguide.fits(240)      # True\nguide.fits(239)      # False",
    "tests": [
      {
        "name": "Class relationship",
        "code": "assert issubclass(EBook, LibraryItem), \"An EBook should be a subclass of LibraryItem.\"\nassert EBook is not LibraryItem, \"EBook should extend the existing class.\"",
        "hint": "Put the parent class name in parentheses in the EBook class header."
      },
      {
        "name": "Parent constructor",
        "code": "assert issubclass(EBook, LibraryItem), \"Set up inheritance before using super().\"\ncalls = []\nclass InitRecorder(LibraryItem):\n    def __init__(self, code):\n        calls.append(code)\n        super().__init__(code)\n\nclass CheckedBook(EBook, InitRecorder):\n    pass\n\nCheckedBook(\"D04\", 72)\nassert calls == [\"D04\"], \"Use super().__init__(code) once with the supplied code.\"",
        "hint": "Inside EBook.__init__, call the next constructor with super(). Pass just the code. Python supplies self."
      },
      {
        "name": "Inherited code",
        "code": "a = EBook(\"M06\", 72)\nb = EBook(\"K53\", 48)\nassert a.get_code() == \"M06\", \"The first edition should keep its own code.\"\nassert b.get_code() == \"K53\", \"The second edition should have its own code.\"",
        "hint": "Let LibraryItem create its private field. A private __code created inside EBook belongs to a different class."
      },
      {
        "name": "Download size",
        "code": "a = EBook(\"R05\", 31)\nb = EBook(\"R06\", 64)\nassert a.get_size_kb() == 31, \"The first edition should keep its 31 kB size.\"\nassert b.get_size_kb() == 64, \"The second edition should store 64 kB.\"",
        "hint": "Save the size on self in the child constructor, then read the same field in get_size_kb()."
      },
      {
        "name": "Space available",
        "code": "book = EBook(\"P28\", 128)\nassert book.fits(128) is True, \"An exact fit should be accepted.\"\nassert book.fits(192) is True, \"A 128 kB file fits into 192 kB.\"\nassert book.fits(127) is False, \"A 128 kB file cannot fit into 127 kB.\"\nsmall = EBook(\"C11\", 20)\nassert small.fits(25) is True, \"A 20 kB file fits into 25 kB.\"\nassert book.fits(25) is False, \"The original 128 kB file still needs more than 25 kB.\"",
        "hint": "Compare available space with the stored size and return the Boolean result. Test the equality case."
      }
    ]
  },
  {
    "id": "polymorphism",
    "title": "Calculate late fees",
    "skill": "Overriding and polymorphism",
    "brief": "The library charges 4 cents per late day on a standard Loan. Different loans offer different discounts. Calculate one bill for a mixed list.",
    "requirements": [
      "Keep the supplied Loan class. Each days argument is a non-negative integer and fees are in cents.",
      "Override fee(days) in StudentLoan. Its first 2 late days are free, then charge 4 cents for each extra day.",
      "Override fee(days) in StaffLoan. Charge 4 cents per day up to a maximum of 30 cents per loan.",
      "total_fees(loans, days) calls each object’s fee(days) and returns their sum. Support new subclasses and return 0 for an empty list."
    ],
    "starter": "class Loan:\n    def fee(self, days):\n        return 4 * days\n\n\nclass StudentLoan(Loan):\n    def fee(self, days):\n        # TODO Allow two free days.\n        pass\n\n\nclass StaffLoan(Loan):\n    def fee(self, days):\n        # TODO Cap the fee at 30 cents.\n        pass\n\n\ndef total_fees(loans, days):\n    # TODO Ask each object for its fee.\n    pass\n",
    "hint": "Call the same method name on every object in the loop. Python selects the method for the current loan.",
    "example": "loans = [Loan(), StudentLoan(), StaffLoan()]\nloans[1].fee(3)       # 4\nloans[2].fee(10)      # 30\ntotal_fees(loans, 3)  # 28",
    "tests": [
      {
        "name": "Student grace period",
        "code": "assert issubclass(StudentLoan, Loan), \"StudentLoan should inherit from Loan.\"\nloan = StudentLoan()\nassert loan.fee(0) == 0, \"A student loan returned on time has no fee.\"\nassert loan.fee(1) == 0, \"The first late day is free.\"\nassert loan.fee(2) == 0, \"The second late day is also free.\"\nassert loan.fee(3) == 4, \"The third late day is the first chargeable day.\"\nassert loan.fee(5) == 12, \"Only three of five late days are chargeable.\"\nassert loan.fee(12) == 40, \"A student loan has two free days. Only staff loans have a cap.\"",
        "hint": "Remove the free days before multiplying by the rate. Never charge a negative amount."
      },
      {
        "name": "Staff fee cap",
        "code": "assert issubclass(StaffLoan, Loan), \"StaffLoan should inherit from Loan.\"\nloan = StaffLoan()\nassert loan.fee(0) == 0, \"An on-time return is free.\"\nassert loan.fee(1) == 4, \"Staff pay the normal rate from the first late day.\"\nassert loan.fee(7) == 28, \"Seven days at 4 cents per day is below the cap.\"\nassert loan.fee(8) == 30, \"The fee first reaches the 30-cent cap on day 8.\"\nassert loan.fee(20) == 30, \"The fee should stay at the cap for longer delays.\"",
        "hint": "Calculate the usual fee first, then compare that amount in cents with the cap."
      },
      {
        "name": "Mixed bill",
        "code": "assert Loan().fee(9) == 36, \"Keep the standard rate at 4 cents per day.\"\nloans = [StaffLoan(), Loan(), StudentLoan()]\nassert total_fees(loans, 9) == 94, \"At nine days the three fees are 30, 36 and 28 cents.\"\nassert total_fees([StudentLoan(), Loan()], 1) == 4, \"At one day a student and a standard loan cost 4 cents together.\"",
        "hint": "Add one fee for every loan using the same number of days. Each object applies its own discount."
      },
      {
        "name": "Empty bill",
        "code": "assert total_fees([], 6) == 0, \"No loans should give a total of 0 cents.\"",
        "hint": "An empty list should skip the loop and leave the starting total unchanged."
      },
      {
        "name": "New loan type",
        "code": "class GuestLoan(Loan):\n    def fee(self, days):\n        return days * 3\n\nloans = [GuestLoan(), Loan(), GuestLoan()]\nassert total_fees(loans, 4) == 40, \"Two new loans at 3 cents per day and one standard loan should total 40 cents.\"\n\nclass FlatLoan(Loan):\n    def fee(self, days):\n        return 5 if days else 0\n\nassert total_fees([FlatLoan(), GuestLoan()], 3) == 14, \"A flat 5-cent fee plus a 9-cent guest fee should total 14 cents.\"",
        "hint": "Call fee(days) on each loan instead of selecting rates with a list of known class names."
      }
    ]
  }
];

;
'use strict';
// Shared between Paper 4 practice and the weekly Python questions. Keep
// comparisons inside this editor. Only pass/fail flags survive a recheck.
window.CodeCoach=(()=>{
  function advice(message){
    if(/^TabError/.test(message))return 'Use spaces throughout the block. Use four spaces per level.';
    if(/^IndentationError/.test(message))return 'Check the block above this line. Align statements at the same level and indent the body of each class or method.';
    if(/^SyntaxError/.test(message)){
      if(message.includes("expected ':'"))return 'Finish the class, method or condition header with a colon.';
      if(/never closed|unmatched|closing parenthesis/.test(message))return 'Pair each opening bracket with its closing bracket. Start with the line above the error.';
      if(message.includes('unterminated string'))return 'Check the opening and closing quotes around each string.';
      return 'Check the punctuation on this line and the end of the line above it.';
    }
    if(/^NameError: name 'self'/.test(message))return 'Inside an instance method, put self first in the parameter list. Check that the statement is indented inside the method.';
    if(/^AttributeError/.test(message))return 'Compare the spelling and underscores with the constructor. Has this object received the attribute before the method uses it?';
    if(/^TypeError: .*positional argument/.test(message))return 'Compare the call with the method header. Python supplies the first argument when you call a method on an instance.';
    return '';
  }
  function compare(rows,previous){
    const passed=rows.filter(r=>r.ok).length;
    const fixed=previous?rows.filter((r,i)=>r.ok&&!previous[i]).length:0;
    const lost=previous?rows.filter((r,i)=>!r.ok&&previous[i]).length:0;
    return {passed,fixed,lost,first:rows.findIndex(r=>!r.ok)};
  }
  // In both editors, indent a selection as a block. In particular, pressing
  // Tab after following a line link must never replace the selected method.
  function bindEditor(input,check){
    let leave=false;
    function replace(text,start,end,select=false){
      if(input.value.length+text.length-(end-start)>input.maxLength)return;
      input.setRangeText(text,start,end,select?'select':'end');
      input.focus({preventScroll:true});
      input.dispatchEvent(new Event('input',{bubbles:true}));
      const step=parseFloat(getComputedStyle(input).lineHeight);
      const y=(input.value.slice(0,input.selectionStart).split('\n').length+1)*step;
      if(y>input.scrollTop+input.clientHeight)input.scrollTop=y-input.clientHeight+12;
    }
    function indent(out=false){
      if(input.readOnly)return;
      const start=input.selectionStart,end=input.selectionEnd;
      if(start===end&&!out){replace('    ',start,end);return;}
      const first=start?input.value.lastIndexOf('\n',start-1)+1:0;
      if(start===end){
        const prefix=input.value.slice(first,start).match(/^(?: {1,4}|\t)/);
        if(prefix)replace(input.value.slice(first+prefix[0].length,start),first,start);
        return;
      }
      const last=input.value.indexOf('\n',end-1);
      const stop=last===-1?input.value.length:last;
      const block=input.value.slice(first,stop);
      const text=out?block.replace(/^(?: {1,4}|\t)/gm,''):block.replace(/^/gm,'    ');
      if(text!==block)replace(text,first,stop,true);
    }
    input.onkeydown=e=>{
      if(e.isComposing||input.readOnly)return;
      const exiting=leave;leave=e.key==='Escape';
      if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();check();return;}
      if(e.altKey||e.ctrlKey||e.metaKey)return;
      if(e.key==='Tab'&&!exiting){
        if(e.shiftKey&&input.selectionStart===input.selectionEnd&&
            !/^[ \t]/.test(input.value.slice(0,input.selectionStart).split('\n').at(-1)))return;
        e.preventDefault();indent(e.shiftKey);return;
      }
      if(e.key!=='Enter'||e.shiftKey)return;
      const line=input.value.slice(0,input.selectionStart).split('\n').at(-1);
      const padding=line.match(/^[ \t]*/)[0]+(line.trimEnd().endsWith(':')?'    ':'');
      if(padding){
        e.preventDefault();
        replace('\n'+padding,input.selectionStart,input.selectionEnd);
      }
    };
    input.title='Tab to indent · Shift+Tab to unindent · Esc then Tab to leave · Ctrl/⌘+Enter to check';
    input.setAttribute('aria-description',input.title);
    return ()=>indent();
  }
  function lineLink(input,button,host,n){
    if(!Number.isInteger(n)||n<1||n>input.value.split('\n').length)return;
    const jump=button(host,'coach-line','Line '+n,()=>{
      const text=input.value.split('\n');
      const start=text.slice(0,n-1).reduce((sum,s)=>sum+s.length+1,0);
      input.focus({preventScroll:true});
      input.setSelectionRange(start,start+text[n-1].length);
      if(input.wrap==='off'){
        const step=parseFloat(getComputedStyle(input).lineHeight);
        input.scrollTop=Math.max(0,(n-4)*step);
        input.scrollLeft=0;
        input.dispatchEvent(new Event('scroll'));
      }
      input.scrollIntoView({block:'nearest'});
    });
    jump.setAttribute('aria-label','Go to line '+n+' in your answer');
  }
  function create({input,report,task,add,button,homework=false,onPassed}){
    let previous=null;
    const line=(host,n)=>lineLink(input,button,host,n);
    function detail(host,row,test){
      const intro=add(host,'div','coach-title');
      add(intro,'strong','',test.name);
      line(intro,row.line);
      const evidence=row.evidence;
      const msg=(row.message||'').replace(/^AssertionError: /,'');
      if(evidence&&['call','expected','actual'].every(k=>typeof evidence[k]==='string')){
        const box=add(host,'div','coach-evidence');
        const setup=typeof evidence.setup==='string'?evidence.setup:'';
        const short=setup&&setup.length<=64&&!setup.includes('\n');
        if(setup&&!short){
          const example=add(box,'details','coach-setup');
          add(example,'summary','','Test setup');
          add(example,'code','',setup);
        }
        add(box,'code','coach-call',short?setup+'\n'+evidence.call:evidence.call);
        const values=add(box,'dl','coach-values');
        for(const [key,label] of [['expected','Expected'],['actual','Your result']]){
          const pair=add(values,'div','coach-'+key);
          add(pair,'dt','',label);
          add(add(pair,'dd'),'code','',evidence[key]);
        }
        if(!setup&&msg&&msg!=='AssertionError')add(host,'p','coach-context',msg);
      }else if(msg&&msg!=='AssertionError')add(host,'p','coach-message',msg);
      add(host,'p','coach-hint',advice(msg)||test.hint);
    }
    function display(result,mark=true){
      report.replaceChildren();
      const root=add(report,'div','code-coach');
      if(result.message){
        const title=add(root,'div','coach-title');
        add(title,'strong','','Check your code');
        line(title,result.line);
        add(root,'p','coach-message',result.message);
        const tip=advice(result.message);
        if(tip)add(root,'p','coach-hint',tip);
      }else if(mark){
        const rows=result.rows;
        if(!Array.isArray(rows)||rows.length!==task.tests.length||rows.some(row=>typeof row?.ok!=='boolean')){
          report.textContent='Checks incomplete. Try again.';return;
        }
        const {passed,fixed,lost,first}=compare(rows,previous);
        previous=rows.map(row=>row.ok);
        const summary=add(root,'div','coach-summary');
        add(summary,'strong','',passed+' / '+rows.length+' checks passed');
        if(fixed)add(summary,'span','coach-fixed',fixed+' fixed');
        if(lost)add(summary,'span','coach-regression',lost+(lost===1?' new issue':' new issues'));
        const track=add(root,'div','coach-meter');
        track.setAttribute('aria-hidden','true');
        for(const row of rows)add(track,'span',row.ok?'passed':'');
        if(first>=0)detail(add(root,'div','coach-focus'),rows[first],task.tests[first]);
        else if(homework)add(root,'p','coach-hint','All checks passed. Your teacher awards the marks.');
        const list=add(root,'details','coach-list');
        add(list,'summary','',first<0?'Review checks':'Other checks ('+(rows.length-1)+')');
        rows.forEach((row,i)=>{
          if(i===first)return;
          const test=task.tests[i];
          if(row.ok)add(list,'div','coach-pass','✓  '+test.name);
          else{
            const item=add(list,'details','coach-more');
            add(item,'summary','',test.name+' · Review');
            detail(item,row,test);
          }
        });
        if(!homework)onPassed?.(passed,summary);
      }else add(root,'strong','','Run complete');
      if(result.output){
        if(mark){
          const output=add(root,'details','coach-list');
          add(output,'summary','','Printed output');
          add(output,'pre','oop-output',result.output);
        }else add(root,'pre','oop-output',result.output);
      }else if(!mark&&!result.message)add(root,'p','','No output. Use print() to inspect values or Check code to run the tests.');
    }
    return {display,reset(){previous=null;report.replaceChildren();}};
  }
  return Object.freeze({create,bindEditor,lineLink});
})();

;
'use strict';
// A coding draft belongs to this browser and profile only. Never add the
// program, output, or errors to shared progress or the feedback payload.
window.OOPPractice=(()=>{
  const tasks=window.OOPTasks;
  let running;
  const stop=()=>{running?.abort();running=null;};
  // Keep editing, selection and IME input in a native textarea. The mirror
  // contains only text and fixed token colours, never student HTML.
  function highlight(mirror,text){
    const re=/(#[^\n]*)|((?:[frb]{0,2})(?:"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'))|\b(class|def|return|if|else|elif|for|in|while|not|and|or|pass|is|from|import|try|except|raise|as|break|continue)\b|\b(self|super|print|str|int|float|list|len|range|bool|None|True|False|\d+)\b|(\b[a-zA-Z_]\w*(?=\())/g;
    const part=document.createDocumentFragment();
    let pos=0;
    for(const m of text.matchAll(re)){
      part.append(text.slice(pos,m.index));
      const token=document.createElement('span');
      token.className='py-'+m.findIndex((v,i)=>i&&v!==undefined);
      token.textContent=m[0];part.append(token);
      pos=m.index+m[0].length;
    }
    part.append(text.slice(pos)+'\n');
    mirror.replaceChildren(part);
  }
  function library(base){
    const key=t=>base+':python:v1:'+t.id;
    function read(t){
      try{
        const x=JSON.parse(localStorage.getItem(key(t))||'null');
        if(typeof x?.source==='string'&&x.source.length<=24000){
          return {source:x.source,best:Number.isInteger(x.best)&&x.best>=0&&x.best<=t.tests.length?x.best:0};
        }
      }catch{}
      return {source:t.starter,best:0};
    }
    const save=(t,x)=>{
      try{localStorage.setItem(key(t),JSON.stringify(x));return true;}catch{return false;}
    };
    return {read,save};
  }
  function tile(host,{add,button,storageKey,open}){
    const {read}=library(storageKey);
    const done=tasks.filter(t=>read(t).best===t.tests.length);
    const next=tasks.find(t=>!done.includes(t));
    const row=add(host,'section','python-tile');
    const picture=add(row,'span','python-glyph','>_');
    picture.setAttribute('aria-hidden','true');
    const words=add(row,'div','');
    add(words,'small','','Paper 4 · Python');
    add(words,'h2','','Object-oriented programming');
    add(words,'p','',done.length+' / '+tasks.length+' complete'+(next?' · '+next.skill:''));
    button(row,'secondary',done.length?'Continue':'Start coding',()=>open(next?.id||tasks[0].id));
  }
  function render(host,id,{add,button,storageKey,open,back}){
    stop();
    const task=tasks.find(x=>x.id===id);
    const {read,save}=library(storageKey);
    const panel=add(host,'section','oop-space');
    const top=add(panel,'div','session');
    button(top,'exit','‹ G12',back);
    add(top,'strong','','Paper 4 · Python');
    if(!task){
      add(top,'span','','OOP');
      add(panel,'h1','','Object-oriented programming');
      add(panel,'p','oop-note','Choose an exercise. Your drafts and results stay on this device.');
      const list=add(panel,'div','oop-list');
      tasks.forEach((t,i)=>{
        const row=button(list,'oop-row','',()=>open(t.id));
        const {source,best}=read(t);
        add(row,'span','oop-number',String(i+1).padStart(2,'0'));
        const name=add(row,'span','');
        add(name,'strong','',t.title);
        add(name,'small','',t.skill);
        add(row,'span','oop-progress',best===t.tests.length?'Passed':best?best+' / '+t.tests.length:source===t.starter?'Start':'Resume');
      });
      return;
    }
    const pos=tasks.indexOf(task);
    button(top,'exit','All tasks',()=>open());
    const current=read(task);
    const grid=add(panel,'div','oop-grid');
    const prompt=add(grid,'article','oop-brief');
    add(prompt,'div','eyebrow','Task '+(pos+1)+' / '+tasks.length+' · '+task.skill);
    add(prompt,'h1','',task.title);
    const brief=add(prompt,'p','',task.brief);
    window.ExamLayout?.written(brief);
    const steps=add(prompt,'ol','');
    for(const instruction of task.requirements)add(steps,'li','',instruction);
    add(prompt,'strong','', 'Example');
    add(prompt,'pre','oop-example',task.example);
    const hint=add(prompt,'details','oop-hint');
    add(hint,'summary','','Hint');
    add(hint,'p','',task.hint);
    const desk=add(grid,'section','oop-work');
    const editor=add(desk,'div','oop-editor');
    const bar=add(editor,'div','oop-title');
    add(bar,'strong','',task.id+'.py');
    const saveState=add(bar,'small','','This device only');
    const box=add(editor,'div','oop-source');
    const numbers=add(box,'div','oop-lines');
    numbers.setAttribute('aria-hidden','true');
    const mirror=add(box,'pre','oop-mirror');
    mirror.setAttribute('aria-hidden','true');
    const input=add(box,'textarea','oop-input');
    input.setAttribute('aria-label','Python code');
    input.setAttribute('autocorrect','off');
    input.setAttribute('autocapitalize','off');
    input.autocomplete='off';input.spellcheck=false;input.wrap='off';input.maxLength=24000;
    input.value=current.source;
    const tools=add(editor,'div','oop-tools');
    const reset=button(tools,'','Reset',()=>{
      if(input.value===task.starter||!window.confirm('Replace your code with the starter? Your best score will stay.'))return;
      coach.reset();input.value=task.starter;changed();input.focus();
    });
    button(tools,'','Download .py',()=>{
      const a=add(tools,'a');
      a.download=task.id+'.py';
      a.href=URL.createObjectURL(new Blob([input.value],{type:'text/plain'}));
      a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    });
    const runButton=button(tools,'oop-run','Run',()=>run(false));
    const checkButton=button(tools,'primary','Check code',()=>run(true));
    const report=add(desk,'section','oop-report');
    report.setAttribute('role','status');report.tabIndex=-1;
    const note=add(desk,'p','oop-note','Practice only · Python runs on this device. ');
    const legal=add(note,'a','','Runtime notices');legal.href='./python-notices.txt';legal.target='_blank';legal.rel='noopener';
    const update=()=>{
      saveState.textContent=save(task,current)?'Saved on this device':'Unsaved · Download .py';
    };
    const lines=()=>{
      numbers.textContent=Array.from({length:input.value.split('\n').length},(_,i)=>i+1).join('\n');
      highlight(mirror,input.value);align();
    };
    function changed(){
      current.source=input.value;
      lines();update();report.replaceChildren();
    }
    function align(){
      numbers.scrollTop=input.scrollTop;
      mirror.style.width=input.clientWidth+'px';mirror.style.height=input.clientHeight+'px';
      mirror.scrollLeft=input.scrollLeft;mirror.scrollTop=input.scrollTop;
    }
    lines();input.oninput=changed;input.onscroll=align;
    const observer=new ResizeObserver(()=>{if(!input.isConnected)observer.disconnect();else align();});
    observer.observe(input);
    window.CodeCoach.bindEditor(input,()=>checkButton.click());
    const coach=window.CodeCoach.create({input,report,task,add,button,onPassed(passed,summary){
      current.best=Math.max(current.best,passed);update();
      if(passed===task.tests.length){
        const next=tasks[pos+1];
        button(summary,'small-btn',next?'Next task':'All tasks',()=>open(next?.id));
      }
    }});
    async function run(mark){
      if(running){stop();return;}
      const control=new AbortController();running=control;
      input.readOnly=true;reset.disabled=true;checkButton.disabled=true;runButton.textContent='Stop';
      report.textContent='Preparing…';
      try{
        const r=await window.PythonPractice.run(input.value,mark?task.tests.map(t=>t.code):[],
          control.signal,text=>{report.textContent=text;});
        if(control.signal.aborted||!report.isConnected)return;
        coach.display(r,mark);
      }catch(error){
        report.textContent=control.signal.aborted?'Stopped. Your draft is safe.':error.message;
      }finally{
        if(running===control)running=null;
        input.readOnly=false;reset.disabled=false;checkButton.disabled=false;runButton.textContent='Run';
        if(report.isConnected)report.scrollIntoView({block:'nearest'});
      }
    }
  }
  return {render,tile,stop};
})();

;
'use strict';
window.AnswerEditors=(()=>{
  const el=(p,tag,cls='',text='')=>{
    const x=document.createElement(tag);x.className=cls;x.textContent=text;p.append(x);return x;
  };
  function button(p,text,fn,cls=''){
    const b=el(p,'button',cls,text);b.type='button';b.onclick=fn;return b;
  }
  const contributor='Jenny Jia · Class of 2028';
  // UI attribution only. Keep student records, reports and exports independent.
  function contributorAvatar(size){
    const img=document.createElement('img');
    img.alt='';img.className='sd-avatar';img.width=img.height=size;
    img.onerror=()=>img.remove();
    img.src='./jenny-jia.webp';
    return img;
  }
  function credit(host,feature){
    const line=el(host,'small','sd-credit');
    line.append(contributorAvatar(24));
    const label=el(line,'span','',feature+' by ');
    el(label,'strong','','Jenny Jia');
    label.append(' · Class of 2028');
    return line;
  }
  function plain(area){
    area.spellcheck=false;area.autocomplete='off';area.autocapitalize='off';
    area.setAttribute('autocorrect','off');area.setAttribute('data-gramm','false');
    area.setAttribute('data-lt-active','false');area.setAttribute('data-gramm_editor','false');
  }
  const step='    ';
  function statement(line){
    return line.replace(/"[^"]*"|'[^']*'/g,'?').split('//')[0].trim().toUpperCase();
  }
  function opener(s){
    const m=s.match(/^(?:(?:PUBLIC|PRIVATE)\s+)?(IF|FOR|WHILE|REPEAT|CASE|FUNCTION|PROCEDURE|TYPE|CLASS)\b/);
    if(!m||m[1]==='TYPE'&&s.includes('='))return '';
    return m[1];
  }
  function closes(s){
    if(/^(ELSE|ELSEIF|THEN)\b/.test(s))return 'IF';
    if(/^OTHERWISE\b/.test(s))return 'CASE';
    if(/^UNTIL\b/.test(s))return 'REPEAT';
    if(/^NEXT\b/.test(s))return 'FOR';
    return s.match(/^END\s*(IF|WHILE|CASE|FOR|PROCEDURE|FUNCTION|TYPE|CLASS)\b/)?.[1];
  }
  const space=line=>line.match(/^[ \t]*/)[0];
  // Resolve closing words against the actual indentation of their opener.
  function indentation(before){
    const lines=before.split('\n'),line=lines.pop(),s=statement(line);
    let current=space(line);
    const match=closes(s);
    if(match){
      const stack=[];
      for(const l of lines){
        const t=statement(l),start=opener(t);
        if(start)stack.push({type:start,pad:space(l)});
        else if(/^(?:END|NEXT\b|UNTIL\b)/.test(t)&&closes(t)&&stack.at(-1)?.type===closes(t))stack.pop();
      }
      const start=stack.reverse().find(o=>o.type===match);
      if(start)current=start.pad+(/^OTHERWISE\b/.test(s)?step:'');
    }
    const more=(opener(s)&&(!/^IF\b/.test(s)||/\bTHEN$/.test(s)))||
      /^(ELSE|ELSEIF|THEN)\b/.test(s)||/^(OTHERWISE|[^:]+:)$/.test(s);
    return {current,next:current+(more?step:'')};
  }
  function code(area){
    plain(area);area.classList.add('sd-code');area.wrap='off';
    area.placeholder='Write your pseudocode here…';area.rows=12;
    const bar=document.createElement('div');bar.className='sd-symbols';
    bar.setAttribute('role','group');bar.setAttribute('aria-label','CIE pseudocode symbols');
    (area.closest('label')||area).before(bar);
    const locked=()=>area.disabled||area.readOnly;
    function insert(text,a=area.selectionStart,b=area.selectionEnd){
      if(locked()||area.maxLength>=0&&area.value.length-b+a+text.length>area.maxLength)return false;
      area.focus({preventScroll:true});area.setSelectionRange(a,b);
      // Use the native editing history where supported.
      if(!document.execCommand?.('insertText',false,text)){
        area.setRangeText(text,a,b,'end');
        area.dispatchEvent(new Event('input',{bubbles:true}));
      }
      return true;
    }
    function indent(out){
      const a=area.selectionStart,b=area.selectionEnd,v=area.value;
      if(a===b&&!out)return insert(step);
      const start=v.slice(0,a).lastIndexOf('\n')+1;
      const end=b>a&&v[b-1]==='\n'?b-1:b;
      const cut=v.slice(start,end),lines=cut.split('\n');
      const result=lines.map(l=>out?l.replace(/^(\t| {1,4})/,''):step+l);
      if(result.join('\n')===cut)return;
      if(insert(result.join('\n'),start,end)){
        const left=Math.max(start,a+result[0].length-lines[0].length);
        area.setSelectionRange(left,b+result.join('\n').length-cut.length);
      }
    }
    for(const [symbol,title] of [['←','Assign'],['<>','Not equal to'],['<=','Less than or equal to'],['>=','Greater than or equal to'],['DIV','Integer division'],['MOD','Remainder'],['AND','Logical AND'],['OR','Logical OR'],['NOT','Logical NOT'],['&','Concatenate']]){
      const b=button(bar,symbol,()=>insert(symbol));b.title=title;
    }
    const keys=el(bar,'span','sd-indent');
    button(keys,'⇤',()=>indent(true)).title='Decrease indent';
    button(keys,'⇥',()=>indent(false)).title='Increase indent';
    for(const b of bar.children)b.onmousedown=e=>e.preventDefault();
    el(bar,'small','','Auto-indent on Enter · Shift + Tab to outdent · No autocomplete');
    function newline(e){
      const a=area.selectionStart,v=area.value.slice(0,a),line=v.slice(v.lastIndexOf('\n')+1);
      const {current,next}=indentation(v);
      e.preventDefault();
      if(current===space(line))insert('\n'+next);
      else insert(current+line.trimStart()+'\n'+next,a-line.length);
    }
    // On touch keyboards there may be no Enter keydown.
    area.onbeforeinput=e=>{
      if(!locked()&&!e.isComposing&&e.cancelable&&e.inputType==='insertLineBreak')newline(e);
    };
    let escape=false;
    area.onkeydown=e=>{
      if(locked()||e.isComposing||e.keyCode===229||e.altKey||e.ctrlKey||e.metaKey)return;
      const skip=escape;escape=e.key==='Escape';
      if(e.key==='Tab'&&!skip){
        e.preventDefault();indent(e.shiftKey);
      }else if(e.key==='Enter')newline(e);
    };
    function align(e){
      if(locked()||e.isComposing||e.inputType!=='insertText'||e.data?.length!==1)return;
      const a=area.selectionStart,before=area.value.slice(0,a),line=before.slice(before.lastIndexOf('\n')+1);
      if(!/^(ELSE|ELSEIF|OTHERWISE|NEXT|UNTIL|END\s*(IF|FOR|CASE|WHILE|TYPE|FUNCTION|PROCEDURE|CLASS))$/i.test(line.trim())||
        /\w/.test(area.value.charAt(a)))return;
      const pad=space(line),{current}=indentation(before);
      if(pad.length>current.length)area.setRangeText(current,a-line.length,a-line.length+pad.length,'preserve');
    }
    area.addEventListener('input',align,true);
    const sync=()=>{for(const b of bar.querySelectorAll('button'))b.disabled=locked();};
    const observer=new MutationObserver(sync);
    observer.observe(area,{attributes:true,attributeFilter:['disabled','readonly']});sync();
    return ()=>{observer.disconnect();bar.remove();area.removeEventListener('input',align,true);
      area.classList.remove('sd-code');area.wrap='soft';area.onkeydown=area.onbeforeinput=null;};
  }
  function replace(area,value){
    if(area.disabled||area.readOnly||value.length>4000)return false;
    area.value=value;area.dispatchEvent(new Event('input',{bubbles:true}));return true;
  }

  // Store readable strings in the existing answer field. Never replace
  // legacy prose merely because a different input mode was selected.
  function encodeBlanks(values){
    return values.length===1?values[0]:
      values.map((x,k)=>x.trim()?'['+(k+1)+'] '+x:'').filter(Boolean).join('\n');
  }
  function readBlanks(raw,n){
    if(n===1)return /[\r\n]/.test(raw)?null:[raw];
    const values=Array(n).fill('');
    if(!raw)return values;
    for(const line of raw.split('\n')){
      const m=line.match(/^\[([1-9]\d*)\] (.+)$/);
      if(!m||+m[1]>n)return null;
      values[+m[1]-1]=m[2];
    }
    return encodeBlanks(values)===raw?values:null;
  }
  function matchable(raw,nLeft,nRight){
    let previous=-1;
    return !raw||raw.split('\n').every(line=>{
      const m=line.match(/^([A-Z]) → ([1-9]\d*)$/);
      if(!m)return false;
      const i=m[1].charCodeAt(0)-65;
      if(i<=previous||i>=nLeft||+m[2]>nRight)return false;
      previous=i;
      return true;
    });
  }
  function linkBoard(host,area,left,right,height,labels=false){
    const links=new Map(),nodes=[],svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 1000 '+height);svg.setAttribute('preserveAspectRatio','none');
    host.append(svg);let selected=null;
    function redraw(){
      svg.replaceChildren();
      for(const [i,j] of links){
        const a=left[i],b=right[j],x=a.x+a.w,y=a.y+a.h/2,z=b.y+b.h/2;
        const path=document.createElementNS(svg.namespaceURI,'path');
        path.setAttribute('d','M'+x+' '+y+' C'+(x+108)+' '+y+' '+(b.x-108)+' '+z+' '+b.x+' '+z);
        path.setAttribute('stroke',['#00846a','#7763c9','#c07d20','#2878b6'][i%4]);svg.append(path);
      }
      for(const {side,i,b} of nodes){
        b.classList.toggle('sd-active',selected===i&&!side);
        const k=side?[...links.keys()].find(key=>links.get(key)===i):i;
        b.classList.toggle('sd-connected',links.has(k));
        b.style.setProperty('--cord',['#00846a','#7763c9','#c07d20','#2878b6'][k%4]||'#00846a');
      }
    }
    for(const [side,boxes] of [left,right].entries())boxes.forEach((box,i)=>{
      const label=side?String(i+1):String.fromCharCode(65+i);
      const b=button(host,labels?box.label:'',()=>{
        if(area.disabled||area.readOnly)return;
        if(!side&&selected!==i){selected=i;return redraw();}
        if(selected===null){
          selected=[...links.keys()].find(k=>links.get(k)===i)??null;return redraw();
        }
        if(!side||links.get(selected)===i)links.delete(selected);
        else links.set(selected,i);
        selected=null;redraw();
        replace(area,[...links].sort((a,b)=>a[0]-b[0]).map(([a,b])=>String.fromCharCode(65+a)+' → '+(b+1)).join('\n'));
      },'sd-port '+(side?'sd-right':'sd-left'));
      b.setAttribute('aria-label',(side?'Right ':'Left ')+label+(box.label?' '+box.label:''));
      place(b,box,height);nodes.push({side,i,b});
    });
    for(const m of area.value.matchAll(/^([A-Z]) → (\d+)$/gm)){
      const a=m[1].charCodeAt(0)-65,b=Number(m[2])-1;
      if(left[a]&&right[b])links.set(a,b);
    }
    redraw();
  }
  function place(node,b,h){
    Object.assign(node.style,{left:b.x/10+'%',top:b.y/h*100+'%',width:b.w/10+'%',height:b.h/h*100+'%'});
  }
  function blanks(host,area,boxes,h){
    const values=readBlanks(area.value,boxes.length);
    boxes.forEach((b,i)=>{
      const input=el(host,'input','sd-blank');plain(input);input.value=values[i];
      input.setAttribute('aria-label','Blank '+(i+1));place(input,b,h);
      input.oninput=()=>{
        const old=values[i];values[i]=input.value;
        if(!replace(area,encodeBlanks(values)))input.value=values[i]=old;
      };
    });
  }
  function weekly(card,area,q){
    plain(area);
    const {kind,pairs,pieces}=window.Weekly.answerKind(q);
    if(kind==='code')return code(area);
    if(kind==='fill'){
      const n=pieces.length-1;
      const values=readBlanks(area.value,n);
      if(!values)return;
      const prompt=card.querySelector('.wk-text');prompt.replaceChildren();
      pieces.forEach((piece,i)=>{
        prompt.append(piece);if(i===n)return;
        const input=el(prompt,'input','sd-inline');plain(input);input.value=values[i];
        input.setAttribute('aria-label','Blank '+(i+1));
        input.oninput=()=>{
          const old=values[i];values[i]=input.value;
          if(!replace(area,encodeBlanks(values)))input.value=values[i]=old;
        };
      });
      area.hidden=true;area.parentElement.hidden=true;
      return;
    }
    if(kind==='match'){
      if(!matchable(area.value,pairs.length,pairs.length))return;
      const h=pairs.length*105,box=(label,i,x)=>({label,x,w:355,y:i*105+6,h:85});
      const board=el(card,'div','sd-board');board.style.aspectRatio='1000 / '+h;
      area.parentElement.before(board);
      linkBoard(board,area,pairs.map(([l],i)=>box(l,i,0)),pairs.map(([,r],i)=>box(r,i,645)),h,true);
      area.hidden=true;area.parentElement.hidden=true;
      card.querySelector('.wk-text').textContent=q.split('\n').filter(s=>!s.includes('|')).join('\n')+' · Select a box on the left, then one on the right.';
    }
  }
  function preview(host,q){
    host.replaceChildren();
    const card=el(host,'div','sd-sample');
    const prompt=el(card,'p','wk-text',q);
    window.ExamLayout?.written(prompt);
    const area=window.Weekly.field(card,'Your answer','textarea','',4000);
    area.rows=5;weekly(card,area,q);
  }
  return {contributor,contributorAvatar,credit,plain,code,indentation,replace,linkBoard,blanks,weekly,preview,readBlanks,matchable};
})();

;
'use strict';

// The assignment owns the answer text and submission. This module never sends
// notes, page images or coordinates to a grading endpoint.
window.StudyDesk=(()=>{
  const el=(p,tag,cls='',text='')=>{
    const x=document.createElement(tag);x.className=cls;x.textContent=text;p.append(x);return x;
  };
  function button(p,text,fn,cls=''){
    const b=el(p,'button',cls,text);b.type='button';b.onclick=fn;return b;
  }
  const cutoff=day=>day?Date.parse(day+'T00:00:00+08:00')+86400000:Infinity;
  const closed=day=>Date.now()>=cutoff(day);
  function watch(node,ms,fn){
    function check(){
      if(!node.isConnected)return;
      if(Date.now()>=ms)return fn();
      setTimeout(check,Math.min(30000,ms-Date.now()));
    }
    if(Number.isFinite(ms))check();
  }
  function notes(host,id,context,opened=false,feature='Notes tool'){
    if(!id)return;
    const key='cs-notes-v1:'+id;
    const dock=el(host,'div','sd-dock');
    const toggle=button(dock,'My notes',()=>open(panel.hidden),'sd-toggle');
    const panel=el(dock,'aside','sd-notes');panel.setAttribute('aria-label','My notes');
    window.AnswerEditors.credit(dock,feature);
    const top=el(panel,'div','sd-row');
    el(top,'strong','','My notes');
    button(top,'×',()=>open(false),'sd-close').setAttribute('aria-label','Close notes');
    const tools=el(panel,'div','sd-row');
    const list=button(tools,'All notes',library);
    button(tools,'+ New note',()=>edit(),'sd-new');
    const body=el(panel,'div','sd-body');
    const status=el(panel,'small','sd-status');
    status.setAttribute('role','status');
    window.AnswerEditors.credit(panel,'Notes tool');
    let records=[],raw,ready=false;
    function open(show){
      toggle.setAttribute('aria-expanded',String(show));panel.hidden=!show;
      if(show&&!ready){
        try{
          raw=localStorage.getItem(key);records=JSON.parse(raw||'[]');
          if(!Array.isArray(records))throw Error();
          const legacy={'\u77e5\u8bc6\u70b9':'Concepts','\u9519\u9898':'Mistakes','\u7591\u95ee':'Questions','\u5176\u4ed6':'Other','\u539f\u5377\u4f5c\u4e1a':'Original past papers'};
          for(const note of records){
            if(Object.hasOwn(legacy,note.category))note.category=legacy[note.category];
            if(Object.hasOwn(legacy,note.source))note.source=legacy[note.source];
          }
          ready=true;edit(records[0]);
        }catch{status.textContent='Could not open notes. Check your browser storage.';tools.hidden=true;}
      }
    }
    function commit(next){
      try{
        if(localStorage.getItem(key)!==raw){
          status.textContent='Notes changed in another tab. Copy your edits before refreshing.';return false;
        }
        const data=JSON.stringify(next);
        localStorage.setItem(key,data);records=next;raw=data;
        status.textContent='Saved in this browser for this profile';return true;
      }catch{status.textContent='Not saved. Copy your note and check your browser storage.';return false;}
    }
    function edit(existing){
      list.textContent='All notes ('+records.length+')';list.onclick=library;
      const record=existing?{...existing}:{id:Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),source:typeof context==='function'?context():context,category:'Concepts',title:'',text:''};
      body.replaceChildren();
      const cats=el(body,'div','sd-cats');
      for(const name of ['Concepts','Mistakes','Questions','Other']){
        const b=button(cats,name,()=>{record.category=name;mark();save();});
        b.setAttribute('aria-pressed',String(record.category===name));
      }
      function mark(){for(const b of cats.children)b.setAttribute('aria-pressed',String(b.textContent===record.category));}
      const title=el(body,'input','sd-title');title.value=record.title;title.placeholder='Note title';title.maxLength=100;
      title.setAttribute('aria-label','Note title');
      const memo=el(body,'textarea','sd-memo');memo.value=record.text;memo.placeholder='Write down an idea, formula or question…';memo.maxLength=16000;
      memo.setAttribute('aria-label','Note text');
      const foot=el(body,'div','sd-row sd-foot');
      el(foot,'small','',record.source);
      const del=button(foot,'Delete',()=>{
        if(confirm('Delete this note?')&&commit(records.filter(r=>r.id!==record.id)))library();
      });del.hidden=!existing;
      status.textContent='Saved on this device only. Notes stay out of submissions.';
      function save(){
        record.title=title.value;record.text=memo.value;
        if(del.hidden&&!record.title&&!record.text)return;
        if(commit([{...record},...records.filter(r=>r.id!==record.id)])){
          list.textContent='All notes ('+records.length+')';del.hidden=false;
        }
      }
      title.oninput=memo.oninput=save;
    }
    function library(){
      body.replaceChildren();status.textContent='Saved on this device only. Notes stay out of submissions.';
      const filter=el(body,'select');filter.setAttribute('aria-label','Filter notes by category');
      for(const name of ['All categories','Concepts','Mistakes','Questions','Other'])el(filter,'option','',name);
      const rows=el(body,'div','sd-list');
      filter.onchange=()=>{
        rows.replaceChildren();
        for(const r of records.filter(r=>!filter.selectedIndex||r.category===filter.value)){
          const b=button(rows,r.title||r.text.slice(0,36)||'Untitled',()=>edit(r));
          el(b,'small','',r.category+' · '+r.source);
        }
        if(!rows.children.length)el(rows,'p','','No notes yet. Select New note to start.');
      };filter.onchange();
    }
    panel.onkeydown=e=>{if(e.key==='Escape'){open(false);toggle.focus();}};
    open(opened);
    return {open,panel};
  }

  const {plain,code,replace,linkBoard,blanks,weekly,readBlanks,matchable}=window.AnswerEditors;
  // Scan horizontal rules, including dotted leaders. Paired rules with
  // vertical sides are boxes. Two facing columns are a matching question.
  function analyse(image){
    const c=document.createElement('canvas'),w=1000,h=Math.round(1000*image.height/image.width);
    if(h>4800||h<40)return {lines:[],left:[],right:[]};
    c.width=w;c.height=h;
    const ctx=c.getContext('2d');ctx.drawImage(image,0,0,w,h);
    const data=ctx.getImageData(0,0,w,h).data;
    const ink=(x,y)=>data[(y*w+x)*4]<182&&data[(y*w+x)*4+3]>100;
    const lines=[];
    for(let y=1;y<h;y++){
      let start=-1,last=-20,count=0;
      for(let x=0;x<w+10;x++){
        if(x<w&&ink(x,y)){
          if(start<0)start=x;
          last=x;count++;
        }else if(start>=0&&x-last>8){
          const width=last-start+1;
          if(width>=86&&count/width>.13){
            const prev=lines.slice(-12).find(l=>y-l.end<5&&Math.abs(l.x-start)<10&&Math.abs(l.w-width)<14);
            if(prev)prev.end=y;
            else lines.push({x:start,y,end:y,w:width,solid:count/width>.84});
          }
          start=-1;count=0;
        }
      }
    }
    const boxes=[],used=new Set();
    for(const t of lines){
      if(!t.solid||used.has(t))continue;
      const b=lines.find(l=>l.solid&&l.y>t.y+24&&l.y<t.y+175&&Math.abs(l.x-t.x)<6&&Math.abs(l.w-t.w)<7);
      if(!b)continue;
      let edges=0;
      for(let y=t.y;y<b.y;y++){
        const edge=x=>[-2,-1,0,1,2].some(d=>ink(x+d,y));
        if(edge(t.x)&&edge(t.x+t.w-1))edges++;
      }
      if(edges<(b.y-t.y)*.7)continue;
      used.add(t);used.add(b);boxes.push({...t,h:b.y-t.y});
    }
    const left=boxes.filter(b=>b.x+b.w<485),right=boxes.filter(b=>b.x>515);
    const pairs=left.length>=2&&right.length>=2;
    const blanks=lines.filter(l=>!used.has(l)&&l.y>35&&l.w<940&&
      !boxes.some(b=>l.y>=b.y&&l.y<=b.y+b.h&&l.x>=b.x-5&&l.x<b.x+b.w)&&
      l.end-l.y<=5&&[-13,-10,-8,-6,-4,5,7,9].every(delta=>{
        const y=delta<0?l.y+delta:l.end+delta;
        let n=0;for(let x=l.x+6;x<l.x+l.w-6;x++)if(ink(x,y))n++;
        return n<l.w*.035;
      })).slice(0,32);
    return {height:h,lines:blanks.map(l=>({x:l.x,y:l.y-34,w:l.w,h:36})),left:pairs?left:[],right:pairs?right:[]};
  }

  function paper(view,stage,image,area,tools,id,hint){
    const region=analyse(image),{left,right,lines}=region,height=region.height||1000*image.height/image.width;
    const modes=el(tools,'select','sd-mode');modes.setAttribute('aria-label','Answer format');
    const layer=el(stage,'div','sd-layer'),wrap=area.closest('.pp-sheet');
    const text=el(area.parentElement,'p','sd-help');area.before(text);
    const options={text:'Written answer',code:'Pseudocode'};
    if(lines.length)options.fill='Fill in the blanks';
    if(left.length&&left.length<=26)options.match='Match the boxes';
    options.manual='Place answer boxes';
    for(const [value,label] of Object.entries(options))el(modes,'option','',label).value=value;
    const key='cs-layout-v1:'+id;
    let layout={boxes:[]};
    try{
      const saved=JSON.parse(localStorage.getItem(key));
      if(Array.isArray(saved?.boxes)&&saved.boxes.length<=32&&saved.boxes.every(box=>
        ['x','y','w','h'].every(k=>Number.isFinite(box?.[k]))&&box.x>=0&&box.y>=0&&
        box.w>0&&box.h>0&&box.x+box.w<=1000&&box.y+box.h<=height+1))layout=saved;
    }catch{}
    let active,detach;
    function compatible(mode){
      if(!Object.hasOwn(options,mode))return false;
      if(mode==='match')return matchable(area.value,left.length,right.length);
      if(mode==='fill'||mode==='manual')return !!readBlanks(area.value,mode==='fill'?lines.length:layout.boxes.length);
      return true;
    }
    const suggested=compatible('match')?'match':compatible('fill')?'fill':'text';
    const chosen=layout.mode||hint||suggested;
    modes.value=compatible(chosen)?chosen:'text';
    function keep(){
      try{localStorage.setItem(key,JSON.stringify(layout));}catch{text.textContent+=' This layout will only last until you leave the page.';}
    }
    function draw(){
      const mode=modes.value,overlay=['match','fill','manual'].includes(mode);
      if(!compatible(mode)){
        modes.value=active;
        alert('This format cannot show your whole answer. Your text has been kept. Copy it before clearing it to switch formats.');
        return;
      }
      active=mode;layout.mode=mode;
      const labels=wrap.querySelector('.hw-labels');
      if(labels)labels.hidden=overlay||mode==='code';
      wrap.dataset.mode=mode;
      layer.replaceChildren();layer.onclick=null;layer.classList.toggle('sd-placing',mode==='manual');
      detach?.();detach=null;
      stage.classList.toggle('sd-zoomed',overlay);
      area.hidden=overlay;area.parentElement.querySelector('.pp-answer-line label').textContent=overlay?'How to answer':'Your answer';
      text.hidden=!overlay;text.replaceChildren();
      if(mode==='match'){
        text.textContent='Select a box on the left, then one on the right. Select the same pair again to remove the line.';
        linkBoard(layer,area,left,right,height);
      }else if(mode==='fill'){
        text.textContent='Type in the green boxes on the question. Press Tab to move to the next blank.';
        blanks(layer,area,lines,height);
      }else if(mode==='manual'){
        text.textContent='Select a blank space on the question to add an answer box. Positions are saved on this device.';
        const render=()=>{layer.replaceChildren();blanks(layer,area,layout.boxes,height);};
        render();
        layer.onclick=e=>{
          if(e.target!==layer||area.disabled||area.readOnly||layout.boxes.length>=32)return;
          const rect=layer.getBoundingClientRect(),x=Math.max(0,Math.min(880,(e.clientX-rect.left)*1000/rect.width));
          const y=Math.max(0,Math.min(height-40,(e.clientY-rect.top)*height/rect.height-20));
          if(layout.boxes.length===1&&area.value&&(!area.value.trim()||!replace(area,'[1] '+area.value)))return;
          layout.boxes.push({x,y,w:Math.min(320,995-x),h:40});keep();render();layer.lastChild.focus();
        };
        button(text,'Remove last box',()=>{
          if(!layout.boxes.length||area.disabled||area.readOnly)return;
          const inputs=layer.querySelectorAll('input'),last=inputs[inputs.length-1];
          if(last.value&&!confirm('Remove the last box and its answer?'))return;
          last.value='';last.oninput();layout.boxes.pop();
          if(layout.boxes.length===1)replace(area,inputs[0].value);
          keep();render();
        });
      }else if(mode==='code')detach=code(area);
      else area.placeholder='Label each part on a new line.';
      keep();
    }
    modes.onchange=draw;draw();
  }
  function recovery(key){
    return {
      read:()=>JSON.parse(localStorage.getItem(key)),
      save:data=>localStorage.setItem(key,data),
      clear:data=>{if(localStorage.getItem(key)===data)localStorage.removeItem(key);}
    };
  }
  return {notes,watch,cutoff,closed,paper,weekly,analyse,plain,code,recovery};
})();

;
'use strict';

// Stable Chapter 1 IDs shared by the marking form and Daily three.
window.PaperFocus=(()=>{
  const groups=Object.freeze([
    ['Number systems','Storage units','Denary to binary','Binary to hex','BCD'],
    ['Signed integers','Ones’ complement','Two’s complement','Read signed values','Overflow'],
    ['Character encoding','Uppercase codes','Decode a character','UTF-8 storage','Padding'],
    ['Images','Minimum colour depth','Vector file size','Bitmap file size','Calculate colour depth'],
    ['Sound sampling','Quantisation levels','Samples per channel','Two-channel file size','Recording length'],
    ['Data compression','Run-length encoding','Maximum run length','Dictionary coding','Space saved']
  ].map(([name,...skills])=>Object.freeze({name,skills:Object.freeze(skills)})));
  const skill=id=>Number.isInteger(id)&&id>=0&&id<24;
  // G12 uses the same seven-day evidence rules and example rotation.
  // Keep G11 teacher choices limited to the original Chapter 1 skills.
  const reviewable=id=>skill(id)||(id>=84&&window.GuestRecall?.networks?.skills.includes(id));
  const name=id=>skill(id)?groups[Math.floor(id/4)].skills[id%4]:'';
  const free=(id,state,due,blocked)=>skill(id)&&!due.includes(id)&&!blocked.has(id)&&
    state.reviews?.[id]?.due==null;

  // Leave at least one ordinary question in the rotation. Follow-ups use
  // string IDs, and waiting or due skills stay with the existing schedule.
  function slot(state,ids,due=[],blocked=new Set()){
    let first=-1,last=-1;
    ids.forEach((id,i)=>{
      if(!free(id,state,due,blocked))return;
      if(first<0)first=i;
      else last=i;
    });
    return last;
  }

  // The whole assigned round must be usable, including any other
  // chapter or homework transfer in the same round. Partial sessions,
  // retries and flashcards cannot establish an independent daily answer.
  const validDay=d=>Number.isSafeInteger(d)&&d>=0&&d<3000000;
  function validRow(row){
    if(!row||!Number.isInteger(row.index)||row.index<0||typeof row.correct!=='boolean'||
        (row.hintUsed!==undefined&&typeof row.hintUsed!=='boolean')||
        (row.scheduled!==undefined&&typeof row.scheduled!=='boolean'))return false;
    const id=row.id;
    if(skill(id))return row.index<(id===0||id===16?9:16);
    if(window.GuestRecall?.networks?.skills.includes(id))return row.index<4;
    const extra=window.GuestTransfer?.items;
    return typeof id==='string'&&extra&&Object.hasOwn(extra,id)&&row.index<extra[id].length;
  }
  function complete(rows){
    return Array.isArray(rows)&&rows.length>0&&rows.length<=3&&
      (rows.length===3||rows[0]?.total===rows.length)&&[...rows].every(validRow)&&
      new Set(rows.map(r=>r.id)).size===rows.length;
  }

  // A check-in has a Shanghai date, not a time. A round on the day marks
  // were returned might precede the feedback. Only later dates qualify.
  function recall(state,id,returnedDay,today){
    if(!reviewable(id)||!validDay(returnedDay)||!validDay(today)||today<returnedDay||
        !Array.isArray(state?.days)||!state.logs||typeof state.logs!=='object'||Array.isArray(state.logs))return null;
    const seen=new Set(),independent=new Set();
    let count=0,result={status:'none',day:null,count,fresh:false};
    for(let day=Math.max(today-6,returnedDay+1);day<=today;day++){
      if(!state.days.includes(day))continue;
      const rows=state.logs[day];
      if(!complete(rows)){
        // An older client may have synced attendance alone. Do not infer
        // either a failure or an unbroken sequence of correct answers.
        result=null;count=0;independent.clear();seen.clear();
        continue;
      }
      const row=rows.find(r=>r.id===id);
      if(!row)continue;
      const fresh=seen.size>0&&!seen.has(row.index);
      seen.add(row.index);
      let status;
      if(row.correct&&row.hintUsed===false){
        count++;
        independent.add(row.index);
        status=independent.size>=2?'retained':'independent';
      }else{
        count=0;independent.clear();
        status=!row.correct?'miss':row.hintUsed===true?'helped':'unknown';
      }
      result={status,day,count,fresh};
    }
    return result;
  }

  // Keep a one-day cooldown even for a round on the return date.
  function lastAttempt(state,id,today,returnedDay){
    for(let d=today-1;d>=returnedDay;d--){
      const rows=state.logs?.[d];
      if(!state.days?.includes(d)||!complete(rows))continue;
      const row=rows.find(r=>r.id===id);
      if(!row)continue;
      if(d===today-1)return null;
      if(d>returnedDay&&row.correct&&row.hintUsed===false){
        // Leave two full days before a second independent check. Retire it
        // once the learner succeeds on different examples on separate days.
        const report=recall(state,id,returnedDay,today);
        if(today-d<3||report?.status!=='independent')return null;
      }
      return d;
    }
    return -1;
  }

  function choose(status,state,today,ids,due=[],blocked=new Set()){
    const {version,returnedDay,gaps}=status||{};
    if(!Number.isInteger(version)||version<1||version>10||!Number.isSafeInteger(returnedDay)||returnedDay<0||
        !Number.isSafeInteger(today)||today<returnedDay||today-returnedDay>6||
        !Array.isArray(gaps)||!gaps.length||gaps.length>8||!state||(state.chapter||1)!==1||
        state.days?.includes(today)||state.sessions?.daily?.day===today||
        !Array.isArray(ids)||ids.length!==3||new Set(ids).size!==3)return null;
    // Only an explicit teacher choice on a partial mark carries meaning.
    // A multi-part question's total alone cannot identify the missed skill.
    const assigned=new Set();
    for(const gap of gaps){
      if(skill(gap?.skill)&&Number.isInteger(gap.mark)&&Number.isInteger(gap.max)&&
          gap.mark>=0&&gap.mark<gap.max)assigned.add(gap.skill);
    }
    const order=[...assigned],canInsert=slot(state,ids,due,blocked)>=0;
    let next=null,oldest=today;
    for(let i=0;i<order.length;i++){
      const id=order[(today-returnedDay+i)%order.length];
      if(!free(id,state,due,blocked))continue;
      const last=lastAttempt(state,id,today,returnedDay);
      if(last===null)continue;
      // A natural match needs no substitution, even with two scheduled reviews.
      if(ids.includes(id))return id;
      if(canInsert&&last<oldest){next=id;oldest=last;}
    }
    return next;
  }
  function example(state,id,today,count){
    const first=window.GuestRecall.pick(state,id,today,count);
    if(!reviewable(id)||!Number.isInteger(first))return first;
    const seen=new Set([state.recent?.[id]]);
    for(let d=today-6;d<today;d++){
      const rows=state.logs?.[d];
      if(complete(rows))seen.add(rows.find(r=>r.id===id)?.index);
    }
    for(let step=0;step<count;step++){
      const index=(first+step)%count;
      if(!seen.has(index))return index;
    }
    return first;
  }
  return Object.freeze({groups,name,choose,slot,recall,example,complete});
})();

;
'use strict';

// Both drafts must be based on the same submission. The caller owns the
// archive, version checks and all persistence, including the local write.
window.PaperCompare=(()=>{
  let serial=0;
  const when=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',
    day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  function add(parent,tag,cls,text){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!=null)node.textContent=text;
    parent.append(node);
    return node;
  }
  function render(host,{pack,local,remote,baseline={},onApply}){
    const group='pp-compare-'+(++serial)+'-';
    const box=add(host,'div','pp-compare');
    const choices=new Map();
    const required=[],suggested=[];
    pack.items.forEach(({id},index)=>{
      const left=local.answers[id],right=remote.answers[id];
      if(left===right)return;
      const before=baseline[id]??'';
      const change={id,number:index+1,before};
      // Erasing a previously submitted answer is also an edit.
      if(left!==before&&right!==before)required.push(change);
      else{
        choices.set(id,left===before?'remote':'local');
        suggested.push(change);
      }
    });
    const saved=Date.parse(remote.stamp);
    if(Number.isFinite(saved))add(box,'p','pp-note','Account copy saved '+when.format(saved)+' Shanghai');
    const remaining=required.length?add(box,'p','pp-compare-count'):null;
    remaining?.setAttribute('role','status');

    function row(parent,{id,number,before}){
      const pair=add(parent,'fieldset','pp-conflict');
      add(pair,'legend','','Question '+number);
      for(const [source,title,answer] of [['local','This device',local.answers[id]],['remote','Account',remote.answers[id]]]){
        const label=add(pair,'label');
        const radio=add(label,'input');
        radio.type='radio';
        radio.name=group+number;
        radio.value=source;
        radio.checked=choices.get(id)===source;
        add(label,'strong','',title);
        const empty=before.trim()?'Answer cleared':'No answer';
        add(label,'span','pp-submitted-answer'+(answer.trim()?'':' pp-blank'),answer.trim()?answer:empty);
        radio.onchange=()=>{
          if(radio.checked){
            choices.set(id,source);
            update();
          }
        };
      }
    }
    required.forEach(item=>row(box,item));
    if(suggested.length){
      const detail=add(box,'details','pp-compare-defaults');
      detail.open=!required.length||suggested.some(({id,before})=>before.trim()&&
        (!local.answers[id].trim()||!remote.answers[id].trim()));
      add(detail,'summary','',suggested.length===1?'Review 1 suggested answer':
        'Review '+suggested.length+' suggested answers');
      add(detail,'p','pp-note','Each edit is selected for you. You can change any selection.');
      suggested.forEach(item=>row(detail,item));
    }
    add(box,'p','pp-note','This updates your draft here. Your account copy stays the same until you save to your account or submit.');
    const apply=add(box,'button','primary pp-compare-apply','Use answers on this device');
    apply.type='button';
    function update(){
      const count=required.filter(({id})=>!choices.has(id)).length;
      apply.disabled=count>0;
      if(remaining)remaining.textContent=count>1?count+' questions need a choice.':
        count?'Choose which answer to keep.':'All choices made.';
    }
    update();
    apply.onclick=()=>{
      if(apply.disabled||!box.isConnected)return;
      const answers=Object.fromEntries(pack.items.map(({id})=>
        [id,choices.get(id)==='remote'?remote.answers[id]:local.answers[id]]));
      onApply({current:local.current,answers});
    };
  }
  return {render};
})();

;
'use strict';

// Live Week 1 accepts later revisions. This is a receipt display only.
// Never use the device clock, the draft time or the date of a teacher return.
window.WeekOneStudent=(()=>{
  const due='Due Wed 30 Dec · 23:59 Shanghai';
  const end=Date.parse('2026-12-31T00:00:00+08:00');
  const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',day:'numeric',
    month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  const time=iso=>typeof iso==='string'&&/(?:Z|[+-]\d\d:\d\d)$/.test(iso)?Date.parse(iso):NaN;
  function receipt(iso){
    const ms=time(iso);
    if(!Number.isFinite(ms))return 'Received · Server time unavailable';
    return 'Received '+fmt.format(ms)+' Shanghai · '+(ms<end?'On time':'Late');
  }
  function notice(course,rows){
    if(!['g11','g12'].includes(course)||!rows?.length)return '';
    if(rows.some((v,i)=>v.version!==i+1||!Number.isFinite(time(v.received))))
      return 'The deadline check needs a complete receipt history. Ask your teacher to check it.';
    if(time(rows.at(-1).received)<end)return '';
    const prior=rows.filter(v=>time(v.received)<end).at(-1);
    if(prior)return 'V'+prior.version+' still counts as on time. V'+rows.at(-1).version+' is a later revision.';
    return rows.length>1?'All submitted versions arrived after the deadline.':'';
  }
  return Object.freeze({due,receipt,notice});
})();

;
'use strict';

// Private question images live in this view only. Neither the class profile
// synchroniser nor the Week 1 submission code receives any part of a pack.
window.PaperPack=(()=>{
  const MiB=1024*1024, maxFile=16*MiB, maxImage=2*MiB, maxAnswer=4000, maxVersions=10;
  const prefix='data:image/png;base64,';
  const code=/^CS-[A-Z0-9]{8}$/;
  const keys=(obj,names)=>obj && typeof obj==='object' && !Array.isArray(obj) &&
    Object.keys(obj).length===names.length && names.every(k=>Object.hasOwn(obj,k));
  const valid=(ok,msg='Choose a valid paper JSON file from your teacher.')=>{
    if(!ok)throw Error(msg);
  };
  const formatTime=iso=>new Date(iso).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'});
  const timestamp=v=>typeof v==='string' && Number.isFinite(Date.parse(v)) && new Date(v).toISOString()===v;
  const field=v=>typeof v==='string' && v.length<=maxAnswer && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v);
  const attempted=text=>!!text.replace(/\((?:[a-d]|i{1,3})\)/g,'').trim();
  const shanghai=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',day:'numeric',month:'short',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const receivedAt=value=>timestamp(value)?shanghai.format(new Date(value))+' Shanghai':'';
  let guard;
  const prepareLeave=()=>!guard||guard.check();
  const stop=()=>guard?.dispose();

  // Read the dimensions before handing any compressed bytes to the browser.
  // The teacher tool writes a single still PNG and no text or profile chunks.
  function png(url) {
    valid(typeof url==='string' && url.startsWith(prefix) && url.length<=prefix.length+4*Math.ceil(maxImage/3));
    const data=url.slice(prefix.length);
    let binary;
    try{binary=atob(data);}catch{valid(false);}
    valid(binary.length>=57 && binary.length<=maxImage && btoa(binary)===data &&
      binary.startsWith('\x89PNG\r\n\x1a\n'));
    const bytes=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
    const view=new DataView(bytes.buffer);
    const width=view.getUint32(16), height=view.getUint32(20);
    valid(width && height && width<=12000 && height<=12000 && width*height<=16000000);
    let pixels=0, end=false;
    for(let pos=8;pos<bytes.length;){
      valid(pos+12<=bytes.length);
      const length=view.getUint32(pos),type=binary.slice(pos+4,pos+8);
      if(pos===8)valid(type==='IHDR' && length===13);
      else if(type==='IDAT')pixels+=length;
      else if(type==='IEND'){
        valid(pixels>0 && length===0 && pos+12===bytes.length);
        end=true;
      }else valid(type==='pHYs' && !pixels && length===9);
      pos+=12+length;
    }
    valid(end);
    return {width,height,blob:new Blob([bytes],{type:'image/png'})};
  }

  async function parse(file) {
    valid(file && /\.json$/i.test(file.name) && file.size>0 && file.size<=maxFile,
      'Choose a paper JSON file of up to 16 MB.');
    let input;
    try{
      const buffer=await file.arrayBuffer();
      valid(buffer.byteLength===file.size);
      input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer));
    }catch{valid(false);}
    return parsePack(input);
  }

  function parsePack(input) {
    return readPack(input,false);
  }

  // Only the authenticated class adapter can supply a lossless transport
  // variant. Private files and the public parsePack API stay PNG-only.
  function readPack(input,fromCloud) {
    valid(keys(input,['format','title','items']) && input.format==='cs-paper-pack-v1');
    const {title,items}=input;
    valid(typeof title==='string' && title.trim()===title &&
      /^[A-Za-z0-9][A-Za-z0-9 .,&()'·–-]{0,59}$/.test(title) && !/CS-[A-Z0-9]{8}/i.test(title));
    valid(Array.isArray(items) && items.length>=1 && items.length<=12);
    valid(JSON.stringify(input).length<=maxFile);
    const seen=new Set();
    const questions=items.map(item=>{
      valid(keys(item,['id','marks','images']));
      const {id,marks,images}=item;
      valid(typeof id==='string' && /^9618_[sw][0-9]{2}_[1-4][1-3]_q[1-9][0-9]?$/.test(id) && !seen.has(id));
      valid(Number.isInteger(marks) && marks>0 && marks<=100);
      valid(Array.isArray(images) && images.length===1);
      seen.add(id);
      const url=images[0];
      if(fromCloud&&typeof url==='string'&&url.startsWith('data:image/webp;base64,')){
        const {width,height,blob}=window.ClassCloud.losslessImage(url);
        valid(blob.type==='image/webp');
        return {id,marks,width,height,blob};
      }
      return {id,marks,...png(url)};
    });
    return {title,items:questions};
  }

  async function decode(item) {
    let image;
    try{image=await createImageBitmap(item.blob);}catch{throw Error('Could not read an image. Ask for a fresh paper file or try a newer browser.');}
    if(image.width!==item.width || image.height!==item.height){image.close();valid(false);}
    return image;
  }

  function validDraft(d,ids){
    return keys(d,['base','current','updated','answers'])&&ids.includes(d.current)&&timestamp(d.updated)&&
      keys(d.answers,ids)&&ids.every(id=>field(d.answers[id]))&&Number.isInteger(d.base)&&d.base>=0&&d.base<=maxVersions;
  }
  // Read only the signed-in student's existing local class-paper archive.
  // Never create a second draft, send the answers, or use a similarly named
  // guest file as evidence of progress. Question order comes from the pack.
  function draftInfo(profile,storageKey,expected){
    if(!code.test(profile)||!storageKey||!expected?.length)return null;
    const prefix=storageKey+':paper-v1:';
    const start=prefix+JSON.stringify([profile,true]).slice(0,-1)+',';
    try{
      let result=null;
      for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i);
        if(!key?.startsWith(start))continue;
        const parts=JSON.parse(key.slice(prefix.length)),ids=parts?.[3];
        if(!Array.isArray(parts)||parts.length!==4||parts[0]!==profile||parts[1]!==true||
          !Array.isArray(ids)||ids.length!==expected.length||!expected.every(id=>ids.includes(id)))continue;
        const stored=JSON.parse(localStorage.getItem(key));
        if(!keys(stored,['versions','draft'])||!Array.isArray(stored.versions)||stored.versions.length)throw Error();
        const d=stored.draft;
        if(d===null)continue;
        if(!validDraft(d,ids)||result)throw Error();
        const answered=ids.filter(id=>attempted(d.answers[id])).length;
        if(answered||d.base)result={base:d.base,question:ids.indexOf(d.current)+1,answered};
      }
      return result;
    }catch{return {unavailable:true};}
  }

  function archive(pack,{profile,storageKey,cloud},versions=[],accountDraft=null) {
    valid(typeof profile==='string' && code.test(profile) && typeof storageKey==='string' && storageKey.length,
      'Select a student or local profile before opening a paper.');
    const ids=pack.items.map(q=>q.id);
    const paper=JSON.stringify([profile,!!cloud,pack.title,ids]);
    const key=storageKey+':paper-v1:'+paper,origin=storageKey+':paper-origin-v1:'+paper;
    const check=answers=>keys(answers,ids)&&ids.every(id=>field(answers[id]));
    const same=(a,b)=>!!a && !!b && ids.every(id=>a[id]===b[id]);
    const inspect=state=>{
      valid(keys(state,['versions','draft']) && Array.isArray(state.versions) && state.versions.length<=maxVersions);
      state.versions.forEach((v,i)=>{
        valid(keys(v,['version','submitted','answers']) && v.version===i+1 && timestamp(v.submitted) &&
          check(v.answers) && ids.some(id=>v.answers[id].trim()));
      });
      const d=state.draft;
      valid(d===null || validDraft(d,ids));
      return state;
    };
    let previous,work,remote=null,reviewed=false;
    const validCopy=d=>keys(d,['base','current','answers','stamp'])&&d.base===work.versions.length&&
      d.base<maxVersions&&ids.includes(d.current)&&check(d.answers)&&ids.some(k=>d.answers[k].trim())&&
      typeof d.stamp==='string'&&Number.isFinite(Date.parse(d.stamp));
    const latest=()=>work.versions.at(-1);
    try{
      previous=localStorage.getItem(key);
      work=previous===null ? {versions:[],draft:null} : inspect(JSON.parse(previous));
      if(cloud){
        // Confirmed class versions come from the teacher service. Only the
        // current draft is retained locally, under a separate storage key.
        inspect({versions,draft:null});work.versions=versions;
        if(work.draft?.base<versions.length && same(work.draft.answers,latest()?.answers)){
          work.draft=null;
          // A response may have been lost after the server received this
          // exact draft. Do not keep offering it as unsent on Today.
          try{unchanged();localStorage.removeItem(key);previous=null;localStorage.removeItem(origin);}catch{}
        }
      }
      valid(!work.draft||work.draft.base<=work.versions.length);
      if(cloud&&accountDraft){
        valid(validCopy(accountDraft));
        remote=accountDraft;
        if(!work.draft||!work.draft.base&&!ids.some(id=>work.draft.answers[id].trim())){
          // Open in memory. A student reading a draft on another device need
          // not leave a second stored copy just by opening Homework.
          work.draft={base:remote.base,current:remote.current,answers:{...remote.answers},
            updated:new Date(remote.stamp).toISOString()};
          reviewed=true;
        }else{
          reviewed=work.draft.base===remote.base&&(same(work.draft.answers,remote.answers)||
            localStorage.getItem(origin)===remote.stamp);
        }
      }
    }catch{throw Error('Cannot open saved answers safely. Check access and browser storage before continuing.');}
    function unchanged(){
      valid(localStorage.getItem(key)===previous,'Another tab changed this paper. Copy any unsaved text and reopen it.');
    }
    function save(state){
      const text=JSON.stringify(inspect(cloud?{versions:[],draft:state.draft}:state));
      unchanged();
      localStorage.setItem(key,text);
      previous=text;work=state;
      rememberOrigin();
    }
    // Only the server revision goes in this side key. A missing revision
    // causes another comparison, never a silent replacement.
    function rememberOrigin(){
      if(!cloud)return;
      try{
        unchanged();
        if(remote&&reviewed&&work.draft)localStorage.setItem(origin,remote.stamp);
        else localStorage.removeItem(origin);
      }catch{/* The answer archive itself was already saved. */}
    }
    const compare=()=>!!remote&&!reviewed&&!!work.draft&&!same(work.draft.answers,remote.answers);
    function applyCopy({current,answers}){
      valid(!pending&&!stale()&&remote&&check(answers)&&ids.includes(current));
      writeDraft(current,answers);
      reviewed=true;
      rememberOrigin();
    }
    async function syncCopy(remove=false,background=false){
      valid(!pending&&!stale()&&!compare()&&cloud,'Compare your drafts first.');
      unchanged();
      const d=work.draft;
      pending=background?'background':true;
      try{
        if(remove){
          valid(remote);
          await cloud.removeDraft(remote.stamp);
          remote=null;
        }else{
          valid(d&&ids.some(id=>d.answers[id].trim()),'Add an answer before saving.');
          const copy=await cloud.saveDraft({base:d.base,current:d.current,answers:{...d.answers}},remote?.stamp??null);
          valid(validCopy(copy)&&same(copy.answers,d.answers)&&copy.current===d.current);
          remote=copy;
        }
        reviewed=true;
        rememberOrigin();
      }finally{pending=false;}
    }
    // A draft can predate multiple confirmed revisions. Compare each answer
    // with the exact version it started from. A first draft starts blank.
    const stale=()=>work.draft?.base<work.versions.length;
    function merge(){
      if(!stale())return null;
      const d=work.draft,base=work.versions[d.base-1]?.answers;
      const answers={...latest().answers},conflicts=[];
      for(const id of ids){
        const before=base?.[id]??'',mine=d.answers[id];
        if(mine===before||mine===answers[id])continue;
        if(answers[id]===before)answers[id]=mine;
        else conflicts.push(id);
      }
      return {answers,conflicts};
    }
    function writeDraft(current,answers){
      const draft=same(answers,latest()?.answers)?null:
        {base:work.versions.length,current,updated:new Date().toISOString(),answers:{...answers}};
      save({versions:work.versions,draft});
    }
    function rebase(choices={}){
      const plan=merge();
      if(!plan)return;
      valid(keys(choices,plan.conflicts),'Choose an answer for every conflict first.');
      for(const id of plan.conflicts){
        valid(['draft','latest'].includes(choices[id]),'Choose which answer to keep.');
        if(choices[id]==='draft')plan.answers[id]=work.draft.answers[id];
      }
      writeDraft(work.draft.current,plan.answers);
      if(remote&&same(work.draft?.answers,remote.answers)){
        reviewed=true;
        rememberOrigin();
      }else if(remote&&!work.draft){
        work.draft={base:remote.base,current:remote.current,answers:{...remote.answers},
          updated:new Date(remote.stamp).toISOString()};
        reviewed=true;
      }
    }
    function draft(current,answers){
      valid(!stale(),'Compare your draft with the latest version before editing.');
      valid((!pending||pending==='background')&&!compare(),'Compare your drafts before editing.');
      valid(check(answers),'Use plain text, up to 4,000 characters per answer.');
      writeDraft(current,answers);
    }
    let pending=false;
    async function submit(){
      valid(!stale(),'Compare your draft with the latest version before submitting.');
      valid(!compare(),'Compare your drafts before submitting.');
      const answers=work.draft?.answers;
      valid(answers||!latest(),'Change an answer to submit a new version.');
      valid(!pending && answers && ids.some(id=>answers[id].trim()),'Answer at least one question first.');
      valid(!same(answers,latest()?.answers),'Change an answer to submit a new version.');
      valid(work.versions.length<maxVersions,'The limit of 10 versions has been reached.');
      const row={version:work.versions.length+1,submitted:new Date().toISOString(),answers:{...answers}};
      const next={versions:[...work.versions,row],draft:null};
      if(!cloud)return save(next);
      unchanged();pending=true;
      let receipt;
      try{
        receipt=await cloud.submit(row,remote?.stamp??null);
        if(receipt===false)throw Error();
      }catch(e){
        if(e?.code==='conflict')throw e;
        throw Error('Submission not confirmed. Your draft stays on this device. Check your connection and reopen this paper before trying again.');
      }finally{pending=false;}
      work=next;remote=null;
      // Never erase a draft edited in a second tab while awaiting confirmation.
      try{
        unchanged();localStorage.removeItem(key);previous=null;localStorage.removeItem(origin);
      }catch{/* The server receipt still stands if local cleanup is unavailable. */}
      return receipt;
    }
    function exportFile(){
      valid(latest());
      if(!cloud)unchanged();
      const {versions}=inspect(cloud?work:JSON.parse(previous));
      return {format:'cs-paper-submission-v1',profile,title:pack.title,versions};
    }
    return {
      draft,submit,exportFile,latest,rebase,syncCopy,applyCopy,
      get comparison(){
        if(!compare()||stale())return null;
        return {local:{current:work.draft.current,answers:{...work.draft.answers}},remote,
          baseline:latest()?.answers??{}};
      },
      get copy(){
        const d=work.draft;
        return {saved:!!remote,matches:!!d&&!!remote&&same(d.answers,remote.answers),
          changed:!!d&&ids.some(id=>d.answers[id].trim())&&!same(d.answers,latest()?.answers),
          current:remote?.current,stamp:remote?.stamp};
      },
      get current(){return work.draft?.current ?? ids[0];},
      get answers(){return {...((work.draft || latest())?.answers ?? Object.fromEntries(ids.map(id=>[id,''])))};},
      get editing(){return !!work.draft || !latest();},
      get stale(){return stale();},
      get conflicts(){return merge()?.conflicts??[];},
    };
  }

  // This is a view of the current draft. Editing a response says nothing
  // about its correctness, and neither grades nor text belong in the plan.
  function plan(pack,book,marked){
    if(!Array.isArray(pack?.items)||typeof book?.latest!=='function'||book.stale||
       !Number.isInteger(marked?.version)||marked.version<1||marked.version>=maxVersions||
       !Array.isArray(marked.review)||!marked.review.length)return null;
    const latest=book.latest();
    if(latest?.version!==marked.version)return null;
    const answers=book.answers,review=new Set(marked.review);
    const indices=[],edited=[],remaining=[];
    const content=text=>text.trim().replace(/\r\n?/g,'\n');
    for(const [i,q] of pack.items.entries()){
      const id=q?.id,mark=marked.items?.[id]?.mark;
      const before=latest.answers?.[id],draft=answers?.[id];
      if(!id||!Number.isInteger(q.marks)||q.marks<1||!Number.isInteger(mark)||mark<0||mark>q.marks||
         review.has(i)!==(mark<q.marks)||!field(before)||!field(draft))return null;
      if(mark===q.marks)continue;
      indices.push(i);
      const value=content(draft);
      if(value&&value!==content(before))edited.push(i);
      else remaining.push(i);
    }
    if(indices.length!==marked.review.length)return null;
    const current=book.editing?pack.items.findIndex(q=>q.id===book.current):0;
    if(current<0)return null;
    const resume=remaining.find(i=>i>=current)??remaining[0]??null;
    return {indices,edited,remaining,resume};
  }

  // A return is a complete set of marks for exactly one submitted version.
  // Keep it separate from the archive, including exports and local drafts.
  function returnedMarks(pack,versions,rows){
    const result=new Map();
    if(!Array.isArray(rows)||rows.length>maxVersions)return result;
    const ids=pack.items.map(q=>q.id);
    const maximum=pack.items.reduce((n,q)=>n+q.marks,0);
    for(const row of rows){
      if(!keys(row,['version','stamp','items']))continue;
      const {version,items}=row;
      // Firestore UTC update times can include microseconds or omit fractions.
      const stamp=typeof row.stamp==='string'&&row.stamp.replace(/:(\d\d)(?:\.(\d{1,9}))?Z$/,
        (_,seconds,fraction='')=>':'+seconds+'.'+fraction.padEnd(3,'0').slice(0,3)+'Z');
      if(!Number.isInteger(version)||versions[version-1]?.version!==version||!timestamp(stamp)||
        rows.filter(r=>r?.version===version).length!==1||!keys(items,ids))continue;
      let score=0;
      const review=[];
      if(!pack.items.every((q,i)=>{
        const value=items[q.id];
        if(!keys(value,['mark','comment'])&&!keys(value,['mark','comment','skill']))return false;
        const {mark,comment}=value;
        if(!Number.isInteger(mark)||mark<0||mark>q.marks||
          !field(comment)||comment.length>400||/[\x80-\x9f]/.test(comment))return false;
        if(Object.hasOwn(value,'skill')&&(mark===q.marks||!Number.isInteger(value.skill)||
          value.skill<0||value.skill>=24))return false;
        score+=mark;
        if(mark<q.marks)review.push(i);
        return true;
      }))continue;
      result.set(version,{version,stamp,items,review,score,maximum});
    }
    return result;
  }

  function render(host,{add,button,back,profile,storageKey,cloud,practise,focus,recall,progress,resume,due='',modes={},showNotes=false,initialQuestion=null}){
    stop();
    const root=add(host,'section','paper-pack');
    const head=add(root,'div','pp-bar');
    const leave=button(head,'pp-link','‹ Back',close);
    const scope=add(head,'small','pp-note');
    const overview=button(head,'pp-link pp-all-questions','',()=>{if(!sending&&!overview.hidden)review();});
    overview.hidden=true;
    const desk=window.StudyDesk;
    const expired=()=>!!desk&&desk.closed(due);
    const weekOne=cloud&&!due&&window.WeekOneStudent;
    const dueLabel=cloud&&add(head,'span','sd-due',due?'Due '+due+' at 23:59 Shanghai':weekOne?.due||'Due Wed 30 Dec · 23:59 Shanghai');

    const error=add(root,'p','pp-error');
    error.setAttribute('role','alert');
    const page=add(root,'div','pp-sheet');
    let pack,book,answers,current,loading=false,dirty=false,sending=false,rebased=false;
    let draftUnavailable=false;
    const notebook=desk?.notes(head,profile,()=>pack?pack.title+' · Q'+((current??0)+1):'Original past papers');
    let feedback=new Map(),feedbackUnavailable=false,returnTimer=null,stopLayout=null;
    const received=new Map();
    let automatic=[],timer,syncing,again=false,checkedDeadline=false;
    let autoSave=false;
    const syncLabel=add(root,'div','sd-sync');
    if(desk)page.before(syncLabel);
    function schedule(){
      if(!desk||(!due&&!autoSave)||!cloud?.saveDraft||expired()||draftUnavailable)return;
      clearTimeout(timer);again=true;
      syncLabel.textContent='Saved here · Syncing…';
      timer=setTimeout(sync,Math.max(0,Math.min(450,desk.cutoff(due)-Date.now()-2500)));
    }
    async function sync(){
      clearTimeout(timer);
      if(syncing)return syncing;
      if(!again||expired()||!book||draftUnavailable){again=false;return;}
      const local=book;
      syncing=(async()=>{
        try{
          while(again&&book===local&&!expired()){
            again=false;
            const copy=local.copy;
            if(copy.changed&&!copy.matches)await local.syncCopy(false,true);
            else if(due&&copy.saved&&!copy.changed)await local.syncCopy(true,true);
          }
          if(book!==local||expired())return;
          syncLabel.textContent=local.copy.matches?
            (due?'Synced · Your latest draft will be submitted at the deadline':'Saved to your account · Not submitted'):
            local.copy.saved?'Your previous account draft is still available.':'No new answers to save';
          page.querySelector('.pp-transfer')?.refresh?.();
        }catch(e){
          if(book!==local)return;
          syncLabel.textContent='Account save unconfirmed. Your answers are still on this device. Reopen the assignment to compare.';
          again=false;if(e.code==='conflict')draftUnavailable=true;
        }
      })();
      try{await syncing;}finally{syncing=null;}
    }
    const available=()=>root.isConnected;
    function showError(e){
      error.textContent=e?.name==='Error'?e.message:'Could not save on this device. Check browser storage and try again.';
      error.scrollIntoView({block:'nearest'});
    }
    function clear(){
      overview.hidden=true;scope.hidden=false;
      stopLayout?.();stopLayout=null;
      if(returnTimer!==null){clearTimeout(returnTimer);returnTimer=null;}
      root.querySelector('.pp-view')?.dispose?.();
      const canvas=page.querySelector('canvas');
      if(canvas)canvas.width=0;
      page.replaceChildren();error.textContent='';
    }
    function release(){
      if(timer)clearTimeout(timer);again=false;clear();feedback.clear();received.clear();feedbackUnavailable=false;pack=book=answers=null;
      dirty=loading=rebased=draftUnavailable=false;
    }
    function close(){
      if(sending || (dirty&&!save(current)))return;
      if(again||syncing){sync().then(()=>{if(available())close();});return;}
      if(pack&&!cloud){start();return;}
      release();back();
    }
    // Keep a small, in-memory hint for Today. Never send draft text, teacher
    // feedback or a list of edits to the synced practice profile.
    function reportProgress(){
      if(!cloud||!progress||!available())return;
      const v=book.latest()?.version;
      const path=plan(pack,book,feedback.get(v));
      progress(path?.edited.length?{version:v,resume:path.resume,
        ids:path.indices.map(i=>pack.items[i].id),edited:path.edited.map(i=>pack.items[i].id)}:null);
    }
    async function open(data,versions,anchor,returns,unavailable,times,copy){
      // Decode one at a time, releasing the full-size surface immediately.
      // A corrupt later question must not leave an unusable assignment.
      for(const item of data.items){
        if(!anchor.isConnected)return;
        // The cloud adapter already decoded each WebP and chose a PNG
        // fallback where necessary. The displayed page is checked again.
        if(item.blob.type==='image/webp')continue;
        (await decode(item)).close();
      }
      if(!anchor.isConnected)return;
      const local=archive(data,{profile,storageKey,cloud},versions,copy);
      pack=data;book=local;
      current=Math.max(0,pack.items.findIndex(q=>q.id===book.current));
      if(showNotes)notebook?.open(true);
      if(cloud&&due)syncLabel.textContent=expired()?'':cloud.saveDraft?
        'Answers save automatically. At the deadline, your latest synced draft will be submitted even if incomplete. Empty drafts are skipped.':'Local preview · Automatic submissions stay in this browser';
      if(cloud){
        for(const {version} of versions)if(timestamp(times?.[version]))received.set(version,times[version]);
        feedback=returnedMarks(data,versions,returns);
        feedbackUnavailable=unavailable===true||(returns!=null&&(!Array.isArray(returns)||feedback.size!==returns.length));
      }
      if(desk&&due){
        const lock=()=>{
          if(book!==local)return;
          if(sending){setTimeout(lock,150);return;}
          dueLabel.textContent='Closed · '+due+' at 23:59 Shanghai';
          dueLabel.classList.add('expired');
          closedView(current??0);
          if(!checkedDeadline&&cloud?.saveDraft&&book.editing&&!dirty&&book.copy.matches){
            checkedDeadline=true;
            setTimeout(()=>{if(book===local&&available())start();},6000);
          }
        };
        desk.watch(root,desk.cutoff(due),lock);
        if(expired())return;
      }
      if(!cloud)leave.textContent='‹ Close paper';
      else{
        reportProgress();
        const version=focus?.version,index=pack.items.findIndex(q=>q.id===focus?.id);
        focus=null;
        if(feedback.has(version)&&index>=0)return markedQuestion(version,index);
        const marked=feedback.get(book.latest()?.version);
        if(book.comparison)return edit(pack.items.findIndex(q=>q.id===book.current));
        if(marked&&resume==='draft'&&book.editing&&marked.version<maxVersions){
          return edit(pack.items.findIndex(q=>q.id===book.current));
        }
        if(marked){
          const path=resume===marked.version?plan(pack,book,marked):null;
          resume=null;
          if(path?.edited.length)return path.resume==null?reviewDraft():markedQuestion(marked.version,path.resume);
          return receipt();
        }
      }
      if(!book.editing||book.latest()?.version===maxVersions)return receipt();
      const jump=pack.items.findIndex(q=>q.id===initialQuestion);
      initialQuestion=null;
      edit(jump>=0?jump:pack.items.findIndex(q=>q.id===book.current));
    }
    function closedView(i){
      current=i;again=false;
      const item=pack.items[i];
      heading('Read only · Q'+(i+1)+' / '+pack.items.length);
      showImage(item);
      const box=add(page,'section','pp-response sd-closed');
      const last=book.latest();
      syncLabel.textContent=automatic.includes(last?.version)?'Auto-submitted · V'+last.version:
        last?'Submission saved · V'+last.version:'No submission receipt yet';
      if(cloud&&cloud.saveDraft)button(box,'pp-link','Refresh receipt',()=>{current=i;start();});
      if(book.editing){
        add(box,'h3','','Draft · Not submitted');
        add(box,'pre','pp-submitted-answer',answers?.[item.id]??book.answers[item.id]);
      }
      if(last){
        add(box,'h3','','Submitted · V'+last.version);
        add(box,'pre','pp-submitted-answer',last.answers[item.id]||'—');
        teacherNote(box,item,last.version);
        const history=add(box,'details','pp-history');
        add(history,'summary','','View submissions');
        for(const row of book.exportFile().versions){
          add(history,'strong','','V'+row.version+' · '+receivedAt(row.submitted));
          add(history,'pre','',row.answers[item.id]||'—');
        }
        button(box,'pp-link','Download submissions',download);
      }
      const bar=add(box,'div','pp-bar');
      if(i)button(bar,'pp-link','‹ Previous',()=>closedView(i-1));
      if(i+1<pack.items.length)button(bar,'primary','Next',()=>closedView(i+1));
    }
    async function start(){
      release();
      leave.textContent='‹ Back';
      scope.textContent=cloud?'Class paper':'This browser only · '+(code.test(profile)?profile:'Guest');
      if(cloud){
        const status=add(page,'p','pp-note','Opening your class paper…');
        status.setAttribute('role','status');
        try{
          const result=await cloud.load();
          if(!status.isConnected)return;
          valid(Array.isArray(result?.versions));
          draftUnavailable=!!result.draftUnavailable;
          automatic=result.automatic||[];
          await open(readPack(result.pack,true),result.versions,status,result.feedback,result.feedbackUnavailable,result.received,result.accountDraft);
        }catch{
          if(!status.isConnected)return;
          status.textContent='Could not open the class paper. Check your sign-in and connection, then try again.';
          button(page,'primary','Try again',start);
          button(page,'pp-link','Use a private file instead',()=>{cloud=null;start();});
        }
        return;
      }
      add(page,'span','pp-tag','Private assignment');
      add(page,'h1','','Open a paper');
      add(page,'p','pp-intro','Choose the paper JSON file your teacher shared. Reopen the same file here to continue your draft.');
      const input=add(page,'input');
      input.type='file';input.accept='.json,application/json';input.hidden=true;
      input.setAttribute('aria-label','Paper JSON file');
      const choose=button(page,'primary','Choose paper',()=>input.click());
      add(page,'p','pp-note','Use a private device. Answers stay in this browser, even after sign-out. Download your submission and send it privately to your teacher.');
      input.onchange=async()=>{
        const file=input.files?.[0];input.value='';
        if(!file || loading)return;
        error.textContent='';
        choose.disabled=loading=true;choose.textContent='Opening paper…';
        try{await open(await parse(file),[],input);}
        catch(e){if(input.isConnected)showError(e);}
        finally{loading=choose.disabled=false;choose.textContent='Choose paper';}
      };
    }
    function save(index){
      if(expired()){showError(Error('The deadline has passed. Answers are now read only.'));return false;}
      try{
        book.draft(pack.items[index].id,answers);
        reportProgress();
        dirty=false;error.textContent='';return true;
      }catch(e){dirty=true;showError(e);return false;}
    }
    function heading(title){
      clear();
      add(page,'span','pp-tag',pack.title);
      const h=add(page,'h1','pp-heading',title);
      h.tabIndex=-1;h.focus({preventScroll:true});
      // Keep the site header still when the question is already in view.
      if(root.getBoundingClientRect().top<0)root.scrollIntoView({block:'start'});
    }
    function showImage(item,container=page,editable=false){
      const tools=add(container,'div','pp-bar pp-tools');
      const [,series,paper,no]=item.id.split('_');
      add(tools,'span','pp-note','9618/'+paper+' · '+(series[0]==='s'?'Jun':'Nov')+' 20'+series.slice(1)+' · '+no.toUpperCase());
      const zoom=add(tools,'div','pp-zoom');
      let scale=0;
      const levels=[100,150,200,300,400];
      const less=button(zoom,'','−',()=>resize(scale-1));
      const fit=button(zoom,'pp-fit','100%',()=>resize(0));
      const more=button(zoom,'','+',()=>resize(scale+1));
      less.setAttribute('aria-label','Zoom out');
      more.setAttribute('aria-label','Zoom in');
      fit.setAttribute('aria-label','Fit to width');
      fit.title='Fit to width';
      const frame=add(container,'div','pp-view');
      frame.tabIndex=0;
      frame.setAttribute('role','region');
      frame.setAttribute('aria-label','Question image. Scroll or drag to pan.');
      const stage=editable&&desk?add(frame,'div','sd-stage'):frame;
      const canvas=add(stage,'canvas');
      canvas.setAttribute('role','img');
      canvas.setAttribute('aria-label',item.id+' · Original question');
      // Resize scans to the physical viewport pixels before compositing.
      // Drawing the full raster at phone width loses thin strokes in print.
      let original;
      const paint=()=>{
        if(!original||!frame.isConnected)return;
        const width=Math.min(item.width,Math.ceil(frame.clientWidth*levels[scale]/100*(devicePixelRatio||1)));
        if(!width||canvas.width===width&&canvas.dataset.ready)return;
        canvas.width=width;canvas.height=Math.ceil(width*item.height/item.width);
        const ctx=canvas.getContext('2d');
        valid(ctx,'This browser cannot display the paper. Try a newer browser.');
        ctx.imageSmoothingEnabled=true;
        ctx.imageSmoothingQuality='high';
        ctx.drawImage(original,0,0,width,canvas.height);
        canvas.dataset.ready='true';
      };
      const observer=new ResizeObserver(paint);
      observer.observe(frame);
      frame.dispose=()=>{observer.disconnect();original?.close();original=null;};
      function resize(next){
        if(next<0||next>=levels.length)return;
        const ratio=levels[next]/levels[scale];
        const left=(frame.scrollLeft+frame.clientWidth/2)*ratio;
        const top=(frame.scrollTop+frame.clientHeight/2)*ratio;
        scale=next;
        fit.textContent=levels[next]+'%';
        (stage===frame?canvas:stage).style.width=fit.textContent;
        const keys=frame.querySelector?.('.hw-scan-keys');
        if(keys)keys.style.width=fit.textContent;
        paint();
        less.disabled=scale===0;more.disabled=scale===levels.length-1;
        frame.scrollLeft=left-frame.clientWidth/2;
        frame.scrollTop=top-frame.clientHeight/2;
      }
      resize(0);
      let drag;
      frame.onpointerdown=e=>{
        if(e.pointerType!=='mouse'||e.button!==0||e.target!==canvas)return;
        frame.setPointerCapture(e.pointerId);
        drag={x:e.clientX+frame.scrollLeft,y:e.clientY+frame.scrollTop};
      };
      frame.onpointermove=e=>{
        if(!drag||!frame.hasPointerCapture(e.pointerId))return;
        frame.scrollLeft=drag.x-e.clientX;frame.scrollTop=drag.y-e.clientY;
      };
      frame.onlostpointercapture=()=>{drag=null;};
      decode(item).then(image=>{
        if(!canvas.isConnected){image.close();return;}
        original=image;
        paint();
        if(editable&&desk&&!expired()){
          desk.paper(frame,stage,original,page.querySelector('.pp-answer'),tools,
            profile+':'+pack.title+':'+item.id,modes[item.id]);
        }
      }).catch(e=>{if(canvas.isConnected)showError(e);});
      let previousScale;
      return wide=>{
        if(wide&&frame.clientWidth<600&&scale===0){
          previousScale=scale;
          const top=frame.scrollTop;
          resize(2);
          frame.scrollLeft=0;frame.scrollTop=top*2;
        }else if(!wide&&previousScale!==undefined){
          resize(previousScale);
          previousScale=undefined;
        }
      };
    }
    function feedbackImage(item){
      const media=window.matchMedia?.('(max-width:939px)');
      if(!media)return showImage(item);
      const original=add(page,'details','pp-original');
      const control=add(original,'summary','','Original question');
      let smallOpen=false;
      control.onclick=()=>{if(media.matches)smallOpen=!original.open;};
      const adapt=()=>{original.open=!media.matches||smallOpen;};
      adapt();
      media.addEventListener?.('change',adapt);
      stopLayout=()=>media.removeEventListener?.('change',adapt);
      showImage(item,original);
    }
    function teacherNote(host,item,version,editing=false){
      const comment=feedback.get(version)?.items[item.id].comment.trim();
      if(!comment)return;
      const block=add(host,'div','pp-teacher-note');
      add(block,'strong','',editing?'Teacher comment · Version '+version:'Teacher comment');
      add(block,'p','',comment);
    }
    function feedbackRetry(host){
      if(!feedbackUnavailable||!book.latest())return;
      const note=add(host,'div','pp-bar pp-retry');
      add(note,'span','pp-note','Some feedback could not be loaded.');
      button(note,'pp-link','Retry',()=>{
        if(!dirty||save(current))return start();
      });
    }
    function previousAnswer(host,v,id,marked){
      const detail=add(host,'details','pp-previous-answer');
      const score=marked?' · '+marked.mark+' / '+pack.items.find(q=>q.id===id).marks:'';
      add(detail,'summary','','Submitted answer · Version '+v.version+score);
      const answer=v.answers[id];
      add(detail,'pre','pp-submitted-answer',answer.trim()?answer:'No answer submitted.');
      if(marked)teacherNote(detail,{id},v.version);
    }
    function edit(index,revision=false){
      const begin=()=>{
        const comparison=book.comparison;
        if(comparison){
          heading('Compare drafts');
          const panel=add(page,'div');
          window.PaperCompare.render(panel,{pack,...comparison,onApply:choice=>{
            if(!panel.isConnected||sending)return;
            try{book.applyCopy(choice);}
            catch(e){showError(e);return;}
            if(!revision)index=pack.items.findIndex(q=>q.id===choice.current);
            begin();
          }});
          return;
        }
        answers=book.answers;
        reportProgress();
        question(index,revision);
      };
      if(!book.stale)return begin();
      const latest=book.latest(),draft=book.answers,conflicts=book.conflicts;
      const choices={};
      function resolve(){
        try{book.rebase(choices);}
        catch(e){showError(e);return;}
        rebased=true;
        begin();
      }
      if(!conflicts.length){
        try{book.rebase();}
        catch(e){
          heading('Your draft is still on this device');
          button(page,'primary','Try again',resolve);
          button(page,'pp-link','View submissions',receipt);
          showError(e);return;
        }
        rebased=true;
        return begin();
      }
      heading('Choose which answers to keep');
      add(page,'p','pp-intro','Your draft and version '+latest.version+
        ' both changed '+(conflicts.length===1?'this answer.':'these answers.')+' Other edits will be kept.');
      for(const id of conflicts){
        const n=pack.items.findIndex(q=>q.id===id)+1;
        const group=add(page,'fieldset','pp-conflict');
        add(group,'legend','','Question '+n);
        for(const [source,text,title] of [['latest',latest.answers[id],'Version '+latest.version],
          ['draft',draft[id],'Draft on this device']]){
          const label=add(group,'label');
          const choice=add(label,'input');
          choice.type='radio';choice.name='keep-'+n;choice.value=source;
          add(label,'strong','',title);
          add(label,'span','pp-submitted-answer',text.trim()?text:'No answer');
          choice.onchange=()=>{
            choices[id]=source;
            keep.disabled=Object.keys(choices).length!==conflicts.length;
          };
        }
      }
      add(page,'p','pp-note','You can edit your draft again before submitting.');
      const keep=button(page,'primary pp-keep','Update draft',resolve);
      keep.disabled=true;
      button(page,'pp-link','Decide later',receipt);
    }
    // Only the latest graded version can receive edits. Progress is derived
    // from the private draft every time, including after a reload or undo.
    function nextReview(path,index){
      return path?.remaining.find(i=>i>index)??path?.remaining.find(i=>i<index);
    }
    function reviewDraft(){
      if(book.comparison||book.stale)return edit(pack.items.findIndex(q=>q.id===book.current));
      answers=book.answers;
      current=pack.items.findIndex(q=>q.id===book.current);
      showReview();
    }
    function reloadCopy(host,message){
      draftUnavailable=true;
      const note=add(host,'div','pp-warning pp-reload');
      add(note,'span','',message);
      button(note,'pp-link pp-reload-copy','Reopen paper',()=>{
        if(!sending&&(!dirty||save(current))){resume='draft';start();}
      });
    }
    // Typing always uses the existing local archive. Only an explicit
    // student action writes a private copy, separate from the teacher inbox.
    function transfer(host,{submit,intro,status}={}){
      if(!cloud?.saveDraft)return;
      if(draftUnavailable){
        reloadCopy(host,'Could not check the account draft. You can keep editing here.');
        if(submit)submit.disabled=true;
        return;
      }
      const quick=status&&window.HomeworkWorkspace&&button(host,'pp-quick-save','Save to account',()=>persist(false));
      if(quick)quick.title='Save all answers privately to continue on another device. Submit separately for marking.';
      const box=add(host,'details','pp-transfer');
      const label=add(box,'summary');
      const body=add(box,'div','pp-copy-body');
      const help=add(body,'p','pp-note');
      const store=button(body,'pp-link pp-send-copy','Save private draft',()=>persist(false));
      if(desk&&!due){
        const opt=add(body,'label','sd-private');
        const check=add(opt,'input');
        check.type='checkbox';check.checked=autoSave;
        add(opt,'span','','Auto-save edits to this account while this paper is open');
        check.onchange=()=>{
          autoSave=check.checked;
          if(autoSave)schedule();
          else{clearTimeout(timer);again=false;syncLabel.textContent='Auto-save to account off. Edits still save on this device.';}
        };
      }
      const discard=button(body,'pp-link pp-discard-copy','Remove account copy',()=>{
        discard.hidden=true;
        ask.hidden=false;
        confirm.focus();
      });
      const ask=add(body,'div','pp-remove');
      add(ask,'p','pp-note','Remove this account copy? Your answers will stay on this device.');
      const confirm=button(ask,'pp-link','Remove copy',()=>persist(true));
      button(ask,'pp-link','Cancel',()=>{ask.hidden=true;discard.hidden=false;discard.focus();});
      const live=add(host,'span','pp-transfer-status');
      live.setAttribute('role','status');
      function update(){
        const copy=book.copy;
        if(intro)intro.textContent=copy.saved?
          'Submit these answers to your teacher and remove the private account draft.':
          'Submit your answers to your teacher. Your draft stays on this device until confirmed.';
        if(status&&!dirty)status.textContent=copy.matches?'Saved to account · Not submitted':book.editing?'Draft on this device':'Matches submission';
        ask.hidden=true;
        const here=pack.items[current].id===copy.current;
        box.hidden=dirty||!copy.saved&&!copy.changed;
        if(quick){
          quick.hidden=dirty||!copy.changed||copy.matches;
          quick.textContent=copy.saved?'Update account draft':'Save to account';
          if(!copy.saved)box.hidden=true;
        }
        live.textContent='';
        label.textContent=copy.matches?'Saved to account':copy.saved?
          (copy.changed?'Update account copy':'Manage account copy'):'Save to account';
        if(quick&&copy.saved&&!copy.matches)label.textContent='Account options';
        store.hidden=!copy.changed||copy.matches&&here;
        store.textContent=copy.matches?'Save this position':'Save private draft';
        discard.hidden=!copy.saved;
        const question=pack.items.findIndex(q=>q.id===copy.current)+1;
        const saved=copy.saved?'Account copy · Q'+question+' · '+shanghai.format(new Date(copy.stamp))+' Shanghai. ':'';
        help.textContent=saved+(copy.matches?'Continue on another device with the same sign-in.':
          copy.changed?'Save all your answers to continue on another device.':
          'Your account still has earlier edits.')+' Only you can open this draft. Submit separately for marking.';
      }
      async function persist(remove){
        if(expired()||sending||!box.isConnected||!save(current))return;
        if(again||syncing)await sync();
        if(!box.isConnected||!book||expired()||sending||draftUnavailable)return;
        if(!remove&&book.copy.matches&&book.copy.current===pack.items[current].id)return update();
        sending=leave.disabled=true;
        const controls=[...page.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled)')];
        controls.forEach(b=>b.disabled=true);
        const area=page.querySelector('.pp-answer'),parts=page.querySelector('.hw-paper-parts');
        if(area)area.readOnly=true;
        if(parts)parts.disabled=true;
        live.textContent=remove?'Removing…':'Saving…';
        if(quick&&!quick.hidden)quick.textContent=live.textContent;
        let failed=false;
        try{
          await book.syncCopy(remove);
          if(remove){
            autoSave=false;
            const check=body.querySelector?.('.sd-private input');
            if(check)check.checked=false;
          }
          if(!box.isConnected)return;
          update();
          box.open=false;
          live.textContent=remove?'Account copy removed.':'Saved to account. Not submitted.';
          syncLabel.textContent=remove?'Account copy removed.':due?'Synced · Will submit at the deadline':'';
          if(!box.hidden)label.focus({preventScroll:true});
        }catch(e){
          if(!box.isConnected)return;
          failed=true;
          box.hidden=true;
          if(quick)quick.hidden=true;
          live.textContent='';
          reloadCopy(host,e?.code==='conflict'?'Your account changed elsewhere. Reopen to compare drafts.':
            'Account update unconfirmed. Reopen to check. Your device draft is safe.');
        }finally{
          sending=leave.disabled=false;
          if(area)area.readOnly=false;
          if(parts)parts.disabled=false;
          controls.forEach(b=>b.disabled=false);
          if(failed&&submit)submit.disabled=true;
        }
      }
      update();
      box.refresh=()=>{if(!draftUnavailable)update();};
      return box.refresh;
    }
    const missingParts=q=>window.PaperParts?.missing(q,answers[q.id])||[];
    function question(index,revision=false){
      current=index;
      const item=pack.items[index],last=index===pack.items.length-1;
      heading('Question '+(index+1)+' of '+pack.items.length+' · '+item.marks+(item.marks===1?' mark':' marks'));
      const workspace=window.HomeworkWorkspace;
      const refresh=workspace?.header({panel:page,items:pack.items,index,add,button,
        progress:q=>!attempted(answers[q.id])?'Unanswered':missingParts(q).length?'Partly answered':'Answered',
        go:revision?null:n=>{if(!sending)move(n);}
      });
      const showCount=()=>{
        if(!cloud)return;
        scope.hidden=true;overview.hidden=false;
        const n=pack.items.filter(q=>attempted(answers[q.id])&&!missingParts(q).length).length;
        overview.textContent='All questions · '+n+'/'+pack.items.length;
        overview.setAttribute('aria-label','All questions · '+n+' of '+pack.items.length+' answered');
      };
      showCount();
      const expandImage=showImage(item,page,!window.PaperParts?.layout(item));
      const response=add(page,'div','pp-response');
      const line=add(response,'div','pp-bar pp-answer-line');
      const label=add(line,'label','','Your answer');
      const status=add(line,'small','pp-note','Draft on this device');
      feedbackRetry(response);
      const previous=book.latest();
      if(previous){
        if(rebased)add(response,'p','pp-note','Draft updated with version '+previous.version+'. Check your changes before submitting.');
        teacherNote(response,item,previous.version,true);
        previousAnswer(response,previous,item.id);
      }
      const area=add(response,'textarea','pp-answer');
      label.htmlFor=area.id='pp-answer';
      area.autocomplete='off';area.spellcheck=false;area.autocapitalize='off';
      area.setAttribute('autocorrect','off');area.rows=revision?4:6;
      area.placeholder='Label each part on a new line. Keep your code indentation.';
      area.value=answers[item.id];area.maxLength=4000;
      const footer=add(response,'div','pp-answer-footer');
      const refreshCopy=transfer(footer,{status});
      const count=add(footer,'div','pp-count');
      count.textContent=area.value.length+' / 4,000';
      let updateRoute=null;
      area.oninput=()=>{
        if(expired()||sending){area.value=answers[item.id];return;}
        count.textContent=area.value.length+' / 4,000';
        answers[item.id]=area.value;
        showCount();
        refresh?.();
        status.textContent=save(index)?(book.editing?'Saved here · Not submitted':'Matches submission'):'Not saved';
        if(!dirty)schedule();
        updateRoute?.();
        refreshCopy?.();
      };
      const nav=add(response,'div','pp-bar pp-actions');
      if(revision){
        if(revision==='review'){
          button(nav,'pp-link','‹ Versions',()=>{if(!dirty||save(index))receipt();});
        }else button(nav,'pp-link','‹ Feedback',()=>{
          if(!dirty||save(index))markedQuestion(previous.version,index);
        });
        const returned=feedback.get(previous.version);
        const route=revision===true&&plan(pack,book,returned);
        if(route&&route.indices.includes(index)&&route.indices.length>1){
          const go=button(nav,'primary pp-next-fix','',()=>{
            if(!save(index))return;
            const next=nextReview(plan(pack,book,returned),index);
            if(next==null)return review();
            markedQuestion(previous.version,next);
          });
          const skip=button(response,'pp-link pp-check-draft','Review answers',review);
          updateRoute=()=>{
            const path=plan(pack,book,returned),next=nextReview(path,index);
            go.textContent=next==null?'Review answers':'Next · Q'+(next+1)+' →';
            skip.hidden=next==null;
            if(!dirty)status.textContent=path?.edited.includes(index)?'Edit saved on this device':
              'Draft on this device';
          };
          updateRoute();
          refreshCopy?.();
        }else button(nav,'primary','Review answers',review);
      }else{
        const prev=button(nav,'pp-link','‹ Previous',()=>move(index-1));
        prev.disabled=index===0;
        button(nav,'primary',last?'Review answers':'Next',()=>last?review():move(index+1));
        if(previous){
          const tools=add(response,'div','pp-bar');
          button(tools,'pp-link','View submissions',()=>{if(!dirty||save(index))receipt();});
          if(!cloud&&!last)button(tools,'pp-link pp-review-shortcut','Review changes',review);
        }
      }
      workspace?.paper({panel:page,area,add,button,expandImage,item});
      function move(next){if(save(next))question(next);}
    }
    function review(){
      if(!save(current))return;
      showReview();
    }
    function showReview(){
      heading('Review answers');
      const answered=pack.items.filter(q=>attempted(answers[q.id])).length;
      const previous=book.latest();
      const changed=previous?pack.items.filter(q=>answers[q.id]!==previous.answers[q.id]).length:0;
      if(previous){
        add(page,'p','pp-change-count',changed+(changed===1?' answer':' answers')+' changed · '+
          (pack.items.length-changed)+' unchanged from version '+previous.version);
      }
      const blanks=pack.items.filter(q=>!attempted(answers[q.id]));
      const partial=cloud&&answered>0&&blanks.length>0;
      const unfinished=pack.items.filter(q=>attempted(answers[q.id])&&missingParts(q).length);
      add(page,'p','pp-note',(answered-unfinished.length)+' of '+pack.items.length+' answered. Select a question to edit it.');
      if(unfinished.length){
        const warn=add(page,'div','hw-omissions');
        const details=unfinished.map(q=>'Q'+(pack.items.indexOf(q)+1)+' '+missingParts(q).join(', '));
        add(warn,'span','','Check missing parts · '+details.join(' · '));
        const next=pack.items.indexOf(unfinished[0]);
        button(warn,'pp-link','Go to Q'+(next+1),()=>{if(!sending&&save(next))question(next);});
      }
      if(cloud&&blanks.length){
        const points=blanks.reduce((sum,q)=>sum+q.marks,0);
        const next=pack.items.indexOf(blanks[0]);
        const tip=add(page,'div','pp-bar pp-outstanding pp-missing');
        add(tip,'span','pp-note',blanks.length+' unanswered · '+points+(points===1?' mark':' marks'));
        button(tip,'pp-link','Go to Q'+(next+1),()=>{if(!sending&&save(next))question(next);});
      }
      const path=previous&&plan(pack,book,feedback.get(previous.version));
      if(path?.remaining.length){
        const info=add(page,'div','pp-bar pp-outstanding');
        const pending=path.remaining.map(i=>'Q'+(i+1)).join(', ');
        add(info,'span','pp-note','Still to revise · '+pending);
        button(info,'pp-link','Review Q'+(path.resume+1),()=>markedQuestion(previous.version,path.resume));
      }
      const list=add(page,'div','pp-list');
      pack.items.forEach((q,i)=>{
        const text=answers[q.id];
        const revised=previous&&text!==previous.answers[q.id];
        const type=previous?(revised?' pp-changed':' pp-unchanged'):'';
        const row=button(list,'pp-row'+type,'',()=>{
          if(save(i))question(i,previous?'review':false);
        });
        add(row,'strong','','Q'+(i+1));
        add(row,'span',attempted(text)?'':'pp-blank',attempted(text)?text.trim():'No answer');
        const missing=missingParts(q);
        add(row,'span','pp-note',!attempted(text)?q.marks+(q.marks===1?' mark':' marks'):missing.length?
          'Check '+missing.join(' '):
          previous?(revised?'Changed':'Unchanged'):'Edit');
      });
      if(answered)window.HomeworkWorkspace?.preview({panel:page,add,
        entries:pack.items.map((q,i)=>({title:'Q'+(i+1)+' · '+q.marks+' marks',text:answers[q.id]}))});
      const version=(book.latest()?.version||0)+1;
      if(due)add(page,'p','pp-note','Due '+due+' at 23:59 Shanghai. You can resubmit until then. Your latest non-empty synced draft will be submitted automatically.');
      if(cloud&&weekOne&&answered&&(!previous||changed))
        add(page,'p','pp-note','Only submitted versions count. Late submissions are accepted and marked late.');
      const intro=add(page,'p','pp-intro',previous&&!changed?'Edit an answer to submit another version.':cloud?
        'Submit your answers to your teacher. Your draft stays on this device until confirmed.':
        'This saves a version on this device. Download it and send it privately to your teacher.');
      let confirmBlanks=null;
      if(partial&&(!previous||changed)){
        const label=add(page,'label','pp-confirm-blanks');
        confirmBlanks=add(label,'input');
        confirmBlanks.type='checkbox';
        add(label,'span','',blanks.length===1?'Submit with 1 question blank':'Submit with '+blanks.length+' questions blank');
        confirmBlanks.onchange=()=>{submit.disabled=draftUnavailable||!confirmBlanks.checked;};
      }
      const submit=button(page,'primary','Submit version '+version,async()=>{
        if(expired()||sending||submit.disabled||draftUnavailable||confirmBlanks&&!confirmBlanks.checked)return;
        sending=leave.disabled=true;error.textContent='';
        const actions=[...page.querySelectorAll('button')].filter(el=>!el.disabled);
        if(confirmBlanks)actions.push(confirmBlanks);
        actions.forEach(el=>el.disabled=true);
        submit.textContent=cloud?'Submitting…':'Saving…';
        try{
          if(again||syncing)await sync();
          valid(!expired()&&!draftUnavailable,'Check the deadline and the draft saved to your account.');
          const confirmation=await book.submit();
          syncLabel.textContent='';
          if(timestamp(confirmation?.received))received.set(version,confirmation.received);
          rebased=false;
          if(submit.isConnected){reportProgress();receipt();}
        }catch(e){
          if(!submit.isConnected)return;
          actions.forEach(el=>el.disabled=false);
          submit.textContent='Submit version '+version;
          if(e?.code==='conflict'){
            submit.disabled=true;
            const control=page.querySelector('.pp-transfer');
            if(control)control.hidden=true;
            reloadCopy(page,'Your account changed elsewhere. Check the latest version before submitting.');
          }else showError(e);
        }finally{sending=leave.disabled=false;}
      });
      const canSubmit=answered&&(!previous||changed);
      submit.disabled=!canSubmit||!!confirmBlanks;
      transfer(page,{submit,intro:canSubmit?intro:null});
      if(book.latest())button(page,'pp-link','View saved submissions',receipt);
    }
    function download(){
      try{
        const data=book.exportFile();
        const file=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
        const a=add(document.body,'a');
        const url=URL.createObjectURL(file);
        a.href=url;
        a.download=data.profile+'-paper-v'+data.versions.length+'.json';
        a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(url),60000);
      }catch(e){showError(e);}
    }
    function earlierReturn(version){
      for(let v=version-1;v>=1;v--)if(feedback.has(v))return feedback.get(v);
      return null;
    }
    function changeNote(host,delta,version){
      const amount=Math.abs(delta),unit=amount===1?' mark':' marks';
      const comment=delta>0?'+'+amount+unit+' since ':delta<0?amount+unit+' below ':'Same mark as ';
      add(host,'p','pp-mark-change'+(delta>0?' pp-improved':''),comment+'version '+version);
    }
    function markedQuestion(version,index){
      const result=feedback.get(version);
      if(!result||!pack?.items[index]||!available())return;
      const item=pack.items[index],{mark,skill}=result.items[item.id];
      const history=book.exportFile().versions;
      const answer=history[version-1].answers[item.id];
      const latest=book.latest().version;
      const partial=mark<item.marks;
      const path=plan(pack,book,result);
      const revised=path?.edited.includes(index);
      heading('Teacher feedback · Version '+version);
      const nav=add(page,'div','pp-bar pp-feedback-nav');
      button(nav,'pp-link','‹ Versions',receipt);
      const select=add(nav,'select','pp-question-select');
      select.setAttribute('aria-label','Review another question');
      pack.items.forEach((q,i)=>{
        const points=result.items[q.id].mark;
        const option=add(select,'option','','Q'+(i+1)+' · '+points+'/'+q.marks+
          (points===q.marks?' · Full marks':path?.edited.includes(i)?' · Draft edited':' · Review'));
        option.value=String(i);
      });
      select.value=String(index);
      select.onchange=()=>markedQuestion(version,Number(select.value));
      feedbackImage(item);
      const panel=add(page,'section','pp-response pp-feedback');
      const line=add(panel,'div','pp-bar pp-result'+(partial?' pp-partial':''));
      add(line,'strong','','Q'+(index+1)+' · '+mark+' / '+item.marks);
      add(line,'span','',!partial?'Full marks':revised?'Draft edited':'To review');
      const earlier=earlierReturn(version);
      if(earlier)changeNote(panel,mark-earlier.items[item.id].mark,earlier.version);
      teacherNote(panel,item,version);
      if(revised){
        add(panel,'strong','pp-submitted-label','Your draft · Not submitted');
        add(panel,'pre','pp-submitted-answer',book.answers[item.id]);
        previousAnswer(panel,history[version-1],item.id);
      }else{
        add(panel,'strong','pp-submitted-label','Your submitted answer');
        add(panel,'pre','pp-submitted-answer',answer.trim()?answer:'No answer submitted.');
      }
      if(earlier)previousAnswer(panel,history[earlier.version-1],item.id,earlier.items[item.id]);
      if(version===latest&&partial&&skill!==undefined){
        recall?.(panel,{skill,stamp:result.stamp,version,id:item.id});
      }
      if(version!==latest){
        add(panel,'p','pp-note','This is an earlier submission. Version '+latest+' is your latest.');
      }else if(!expired()&&latest<maxVersions){
        const useDraft=book.editing&&book.answers[item.id]!==answer;
        button(panel,partial?'primary pp-revise-question':'pp-link pp-revise-question',
          useDraft?'Continue draft here':'Edit this answer',()=>edit(index,true));
      }
      if(partial&&typeof practise==='function'){
        // Keep focus on the trigger so the practice dialog can restore it.
        let pending=false;
        const label=window.PaperFocus?.name(skill);
        const related=button(panel,'pp-link pp-practise',label?'Practise · '+label:'Try a related question',async()=>{
          if(pending||!related.isConnected||(dirty&&!save(current)))return;
          pending=true;error.textContent='';
          try{
            related.focus({preventScroll:true});
            const revision=path?{number:index+1,onEdit:()=>{
              if(!available()||!related.isConnected||page.querySelector('.pp-practise')!==related||
                  sending||book?.latest()?.version!==version)return;
              edit(index,true);
              const area=page.querySelector('.pp-answer');
              area?.focus({preventScroll:true});
              area?.scrollIntoView({block:'nearest'});
            }}:null;
            const launched=revision?practise(item.id,version,skill,revision):
              label?practise(item.id,version,skill):practise(item.id,version);
            if(await launched===false)throw Error();
          }catch{
            if(related.isConnected)showError(Error('Related practice is unavailable right now. Try again later.'));
          }finally{pending=false;}
        });
      }
      const next=path?nextReview(path,index):result.review.find(i=>i>index);
      if(next!=null)button(panel,'pp-link pp-next-review','Review Q'+(next+1)+' →',()=>markedQuestion(version,next));
      else if(path?.edited.length)button(panel,'pp-link pp-next-review','Review draft',reviewDraft);
    }
    function returnedSummary(marked){
      const n=marked.review.length;
      const path=plan(pack,book,marked);
      const box=add(page,'div','pp-bar pp-returned');
      const info=add(box,'div');
      add(info,'strong','pp-score',marked.score+' / '+marked.maximum+' marks');
      const earlier=earlierReturn(marked.version);
      if(earlier)changeNote(info,marked.score-earlier.score,earlier.version);
      if(!path){
        add(info,'p','pp-note',n?n+' to review · '+(pack.items.length-n)+' with full marks':'Full marks on every question');
        button(box,'primary pp-review-feedback',n?'Review feedback':'See marked answers',
          ()=>markedQuestion(marked.version,marked.review[0]??0));
        return;
      }
      const done=path.edited.length;
      const progress=add(info,'p','pp-fix-summary',done+' of '+n+' '+(n===1?'answer':'answers')+' revised');
      const strip=add(info,'div','pp-fix-track');
      strip.setAttribute('aria-hidden','true');
      for(const i of path.indices)add(strip,'span',path.edited.includes(i)?'pp-edited':'');
      if(done)progress.textContent+=' · Draft only';
      button(box,'primary pp-review-feedback',path.resume===null?'Review draft':
        (done?'Continue · Q':'Review Q')+(path.resume+1),
        ()=>path.resume===null?reviewDraft():markedQuestion(marked.version,path.resume));
      const list=add(page,'details','pp-breakdown');
      add(list,'summary','','All '+pack.items.length+' questions');
      pack.items.forEach((q,i)=>{
        const {skill,mark}=marked.items[q.id];
        const row=button(list,'pp-breakdown-row','',()=>markedQuestion(marked.version,i));
        add(row,'strong','','Q'+(i+1));
        add(row,'span','',mark===q.marks?'Full marks':path.edited.includes(i)?'Draft edited':
          (window.PaperFocus?.name(skill)||'To review'));
        add(row,'strong','',mark+' / '+q.marks);
      });
    }
    // Check just this receipt while it is visible. Never refresh the entire
    // sheet, move focus, or replace a revision the student has started.
    function watchReturn(note,version){
      if(!cloud.checkReturn||feedbackUnavailable)return;
      let left=10;
      const check=async()=>{
        if(!note.isConnected)return;
        if(!document.hidden){
          try{
            const reply=await cloud.checkReturn(version);
            if(!note.isConnected)return;
            if(reply){
              const result=returnedMarks(pack,book.exportFile().versions,[reply]).get(version);
              if(!result)return;
              feedback.set(version,result);
              note.textContent='Your teacher has returned version '+version+'. ';
              button(note,'pp-link','View feedback',receipt);
              return;
            }
          }catch{/* A transient error must not disturb the submission receipt. */}
        }
        if(note.isConnected&&--left>0)returnTimer=setTimeout(check,60000);
      };
      note.setAttribute('role','status');
      returnTimer=setTimeout(check,60000);
    }
    function receiptTime(row){
      if(cloud&&weekOne)return weekOne.receipt(received.get(row.version));
      const at=receivedAt(received.get(row.version));
      return !cloud?formatTime(row.submitted):at?'Received '+at:'Received · Server time unavailable';
    }
    function receipt(){
      const last=book.latest();
      const marked=feedback.get(last.version);
      reportProgress();
      heading((marked?'Teacher feedback':cloud?'Submitted':'Saved locally')+' · Version '+last.version);
      if(cloud&&weekOne&&marked)add(page,'p','pp-note',receiptTime(last));
      add(page,'p','pp-note',marked?'Returned '+formatTime(marked.stamp):
        receiptTime(last)+' · '+last.version+' of '+maxVersions+' versions');
      if(cloud&&weekOne){
        const rows=Array.from({length:last.version},(_,i)=>({version:i+1,received:received.get(i+1)}));
        const note=weekOne.notice('g11',rows);
        if(note)add(page,'p','pp-note pp-deadline-history',note);
      }
      if(cloud&&book.editing)add(page,'p','pp-outstanding','Your local edits have not been submitted.');
      if(marked)returnedSummary(marked);
      else if(cloud){
        const note=add(page,'p','pp-intro','Your teacher can now see this submission.'+
          (feedbackUnavailable?'':' Awaiting feedback for version '+last.version+'.'));
        if(last.version>1){
          const before=book.exportFile().versions[last.version-2];
          const changes=pack.items.flatMap(({id},i)=>last.answers[id]===before.answers[id]?[]:['Q'+(i+1)]);
          if(changes.length)add(page,'p','pp-note pp-sent-changes','Changed since version '+before.version+' · '+changes.join(', '));
        }
        watchReturn(note,last.version);
      }
      else add(page,'p','pp-intro','Send this file privately to your teacher. It contains your profile code and all submitted versions, without images or drafts.');
      feedbackRetry(page);
      const actions=add(page,'div','pp-bar pp-actions');
      button(actions,cloud?'pp-link':'primary',cloud?'Download a copy':'Download submission',download);
      if(!expired()&&last.version<maxVersions)button(actions,cloud&&!marked?'primary':'pp-link',book.editing?'Continue draft':'Revise answers',
        ()=>edit(pack.items.findIndex(q=>q.id===book.current)));
      const history=add(page,'div','pp-history');
      if(last.version===maxVersions&&book.editing){
        const draft=add(history,'details'),saved=book.answers;
        add(draft,'summary','','Unsubmitted draft on this device');
        add(draft,'p','pp-note','The 10-version limit has been reached. You can still copy your draft.');
        pack.items.forEach((q,i)=>{
          add(draft,'small','pp-note','Q'+(i+1));
          add(draft,'pre','',saved[q.id].trim()?saved[q.id]:'No answer');
        });
      }
      add(history,'h2','','Version history');
      for(const row of book.exportFile().versions.slice().reverse()){
        const returned=feedback.get(row.version);
        const detail=add(history,'details');
        const summary=add(detail,'summary','','Version '+row.version+' · '+receiptTime(row));
        if(returned){
          add(summary,'strong','pp-history-score','Returned · '+returned.score+' / '+returned.maximum);
          button(detail,'pp-link pp-history-feedback','View feedback for version '+row.version,
            ()=>markedQuestion(row.version,returned.review[0]??0));
        }else if(cloud&&!feedbackUnavailable&&row.version!==last.version)
          add(summary,'span','pp-note','Awaiting feedback');
        pack.items.forEach((q,i)=>{
          add(detail,'small','pp-note','Q'+(i+1)+' · '+q.id+
            (returned?' · '+returned.items[q.id].mark+' / '+q.marks:''));
          add(detail,'pre','',row.answers[q.id].trim()?row.answers[q.id]:'No answer');
        });
      }
    }

    // Also release surfaces when a route change removes the view or the
    // browser puts it in the back/forward cache.
    function hide(){
      if(again&&!expired())sync();
      release();
      if(available())button(page,'primary','Reopen paper',start);
    }
    function warn(event){
      if(!available()||(!dirty&&!sending&&!again&&!syncing))return;
      event.preventDefault();event.returnValue=true;
    }
    function check(){
      if(!available())return true;
      if(sending)return false;
      if(again||syncing){sync();syncLabel.textContent='Syncing. Wait for confirmation before leaving.';return false;}
      return !dirty||save(current)||window.confirm('This answer could not be saved. Discard the unsaved text and leave?');
    }
    function dispose(){
      if(guard?.dispose!==dispose)return;
      guard=null;
      observer.disconnect();
      window.removeEventListener('pagehide',hide);
      window.removeEventListener('beforeunload',warn);
      release();
    }
    const observer=new MutationObserver(()=>{if(!available())dispose();});
    guard={check,dispose};
    observer.observe(host,{childList:true});
    window.addEventListener('pagehide',hide);
    window.addEventListener('beforeunload',warn);
    start();
  }
  return Object.freeze({render,parse,parsePack,archive,plan,draftInfo,receivedAt,prepareLeave,stop});
})();

;
'use strict';

window.NetworkExplainA={
  24:[
    {
      prompt:'A museum links two galleries across a courtyard with its own fibre cable. Explain why this can be one LAN even though the galleries are in separate buildings.',
      points:[
        'Both galleries are on one small site, so the network covers a limited area.',
        'The museum can own and manage the entire link between the galleries.'
      ]
    },
    {
      prompt:'A hospital connects its network to a clinic 500 km away. Explain how this system can include both LANs and a WAN.',
      points:[
        'The devices within each site can form a local area network.',
        'The connection between the two sites spans a large geographical area and forms part of a WAN.'
      ]
    }
  ],
  25:[
    {
      prompt:'Five receptionists share a single network scanner. Explain how sharing cuts equipment costs and why a receptionist may still have to wait.',
      points:[
        'All five computers can use the same scanner, so the office buys only one.',
        'The scanner can scan only one batch at a time, so another user may have to wait.'
      ]
    },
    {
      prompt:'An office keeps all project files on a shared LAN drive. Explain how this simplifies backup and why a second folder on the same disk is a poor backup location.',
      points:[
        'One backup job can copy the shared files without visiting each workstation.',
        'A disk failure could destroy the originals and the backup together.'
      ]
    }
  ],
  26:[
    {
      prompt:'A ferry sails beyond mobile coverage with a clear view of the sky. Suggest a way to keep its onboard Wi-Fi connected to the Internet and explain how it reaches land.',
      points:[
        'The ferry can use a satellite Internet service with an antenna on board.',
        'A satellite relays data between the ferry and a ground station linked to the Internet.'
      ]
    },
    {
      prompt:'A café has two independent Internet lines. Its Wi-Fi router can switch between them automatically. Explain how customers can open new websites after the first line fails.',
      points:[
        'The customers can still send requests to the router over the local Wi-Fi network.',
        'The router forwards those requests to the Internet over the second line.'
      ]
    }
  ],
  28:[
    {
      prompt:'A laptop requests an IP address. A router running the address allocation service replies. Identify the client and server in this exchange and justify each role.',
      points:[
        'The laptop acts as the client because it requests an address.',
        'The router acts as the server because it provides the address allocation service.'
      ]
    },
    {
      prompt:'A TV supplies a film list requested by a phone app. The TV then requests a cover image from an online store. Explain how the role of the TV changes.',
      points:[
        'The TV acts as a server when it supplies the list to the app.',
        'It acts as a client when it asks the store for an image.'
      ]
    }
  ],
  29:[
    {
      prompt:'In a peer-to-peer network, a designer downloads a font from a colleague and shares a logo with another colleague. Explain the two roles of the designer’s computer.',
      points:[
        'It acts as a client when it requests the font from a peer.',
        'It acts as a server when it supplies the logo directly to another peer.'
      ]
    },
    {
      prompt:'A club shares files directly between 15 laptops. Each holds different files. Explain why making a complete backup can be harder than using one central file server.',
      points:[
        'The backup must collect files from each laptop because no single device holds the full set.',
        'If one laptop is offline during the backup, its latest files may be missed.'
      ]
    }
  ],
  30:[
    {
      prompt:'Ticket desks use thin clients to access a booking app on one server. Explain why an update to the booking rules can take effect at every desk after one installation.',
      points:[
        'The server runs the booking rules, so the new version is installed there once.',
        'Each desk uses the updated server application and displays the results it receives.'
      ]
    },
    {
      prompt:'A mapping app on a thick client downloads the coordinates of every road in view. Explain how a user can then rotate the map repeatedly without more downloads.',
      points:[
        'The client keeps a local copy of the road coordinates.',
        'Its own processor recalculates and draws each new view from those coordinates.'
      ]
    }
  ],
  32:[
    {
      prompt:'A workstation on a shared bus sends a broadcast frame to all stations. Explain how one transmission can deliver the frame to every other station.',
      points:[
        'The signal travels along the shared cable and reaches all the attached stations.',
        'Each network interface recognises the broadcast destination address and accepts the frame.'
      ]
    },
    {
      prompt:'A coaxial bus cable is cut in two. Explain why even two computers on the same half may now have trouble exchanging frames.',
      points:[
        'The cut leaves a new cable end without a terminator, so signals can reflect back.',
        'Reflected signals can interfere with transmissions and corrupt frames on that half.'
      ]
    }
  ],
  33:[
    {
      prompt:'A switch connects the devices in a wired star. The printer cable breaks. Explain why nobody can print even though the workstations can still send files to each other.',
      points:[
        'The broken link cuts off the only path between the printer and the central switch.',
        'The workstations have separate working links to the switch, so it can still forward their frames.'
      ]
    },
    {
      prompt:'Two labs each have a wired star. One cable links their switches. The switch in Lab B loses power. Explain the effect on transfers within each lab.',
      points:[
        'Lab B loses local transfers because every path between its computers uses the failed switch.',
        'Lab A can still transfer files locally because those frames need only its own switch.'
      ]
    }
  ],
  34:[
    {
      prompt:'Routers A, B and C form a full mesh. The cable between A and B fails. Explain how A can still send data to B if the routers can adapt their routes.',
      points:[
        'A still has a direct link to C and can send the packet there.',
        'C can forward the packet over its own direct link to B, bypassing the failed cable.'
      ]
    },
    {
      prompt:'Four devices are already connected. Explain how many new cables a fifth device needs in a full mesh and in a star with a spare switch port. Each link uses one cable.',
      points:[
        'A full mesh needs four new cables because the device must connect directly to each existing device.',
        'A star needs one new cable because the device connects only to the central switch.'
      ]
    }
  ]
};

;
'use strict';

window.NetworkExplainB={
  36:[
    {
      prompt:'A switch starts with an empty table. A camera on port 5 sends a frame to a recorder on port 2. Explain how the switch knows where to send the reply.',
      points:[
        'It learns the camera’s source MAC address on port 5 from the first frame.',
        'The reply has that destination MAC address, so the switch forwards it only through port 5.'
      ]
    },
    {
      prompt:'A bridge links two LAN segments. It knows that a till and a printer are both on the left segment. Explain what it does with a frame from the till to the printer.',
      points:[
        'It looks up the destination MAC address and finds the printer on the incoming segment.',
        'It filters out the frame, leaving the link to the right segment free.'
      ]
    }
  ],
  37:[
    {
      prompt:'A wireless scanner sends a stock count to a server on the same LAN. The server is wired. Explain the roles of the scanner’s wireless interface and the access point.',
      points:[
        'The wireless interface transmits the data in a Wi-Fi frame using radio waves.',
        'The access point bridges the wireless and wired parts of the LAN, forwarding the data to Ethernet.'
      ]
    },
    {
      prompt:'An Ethernet hub repeats a frame for PC A to both A and B. Explain how the two network interface cards decide whether to pass this unicast frame to their computers.',
      points:[
        'Each card compares the destination MAC address in the frame with its own MAC address.',
        'A accepts the matching frame and B discards it because the address differs.'
      ]
    }
  ],
  38:[
    {
      prompt:'A router has routes to the sports hall and the library through different ports. Explain how it chooses the port for a packet addressed to a library PC.',
      points:[
        'It reads the destination IP address of the library PC from the packet.',
        'It matches the address to the library network in its routing table and uses the listed port.'
      ]
    },
    {
      prompt:'A router forwards a packet from one Ethernet LAN to a PC on another directly connected LAN. With no address translation, describe the outgoing destination IP and MAC addresses.',
      points:[
        'The packet keeps the destination IP address of the receiving PC.',
        'The new frame uses the PC’s MAC address instead of the router’s MAC address.'
      ]
    }
  ],
  40:[
    {
      prompt:'The network cables between two buildings must carry data without creating an electrical connection. Explain why optical fibre with no metal parts is suitable.',
      points:[
        'The fibre carries the data as pulses of light.',
        'The glass is an insulator, so it provides no conducting path between the buildings.'
      ]
    },
    {
      prompt:'A long cable route passes industrial motors and has no power for repeaters. Explain how fibre can help with both electrical interference and signal loss compared with copper.',
      points:[
        'Electrical noise from the motors does not disturb the light pulses in the fibre.',
        'Lower signal loss per metre lets fibre carry data further without a powered repeater.'
      ]
    }
  ],
  41:[
    {
      prompt:'A call drops when a nurse wheels a tablet into a wing with poor Wi-Fi. Explain how a second wired access point in that wing could keep the tablet connected as it moves.',
      points:[
        'The second access point extends radio coverage into the weak area.',
        'With overlapping coverage on the same WLAN, the tablet can roam between access points.'
      ]
    },
    {
      prompt:'Laptops share one Wi-Fi channel with several PCs that upload large videos. Explain how moving the PCs to wired Ethernet could speed up transfers from the laptops.',
      points:[
        'Moving the busy PCs off Wi-Fi removes their transmissions from the shared radio channel.',
        'The laptops can use more of the available airtime to transfer their files.'
      ]
    }
  ],
  42:[
    {
      prompt:'A mountain blocks a direct microwave link between two villages. Both villages can see a mast on the summit. Explain how a powered relay there could connect them.',
      points:[
        'Each village has a clear line of sight to the mast, giving two unobstructed radio paths.',
        'The relay receives the signal from one village and retransmits it towards the other.'
      ]
    },
    {
      prompt:'A ship doubles the bit rate of its satellite link without changing the route. Explain why a large file can arrive sooner while the first bit still takes as long to arrive.',
      points:[
        'The ship can put all the bits of the file onto the link in less time.',
        'The signal still travels the same distance at the same speed, so its travel time is unchanged.'
      ]
    }
  ],
  44:[
    {
      prompt:'A sensor uses shared half-duplex Ethernet. Its first frame has just finished and a second is ready. Explain why it cannot simply send the next frame straight away.',
      points:[
        'Ethernet requires a gap between successive frames.',
        'The sensor must check that the medium is still idle and defer if another station is sending.'
      ]
    },
    {
      prompt:'On shared half-duplex Ethernet, a PC detects a signal too weak to decode the destination but strong enough to sense a carrier. Explain how it should decide when to send.',
      points:[
        'The carrier indicates a busy medium even though the PC cannot read the address.',
        'It defers transmission until the medium has been idle for the required gap.'
      ]
    }
  ],
  45:[
    {
      prompt:'A shared half-duplex Ethernet bus is lengthened within its permitted limit. Explain why a distant station now has more time to start a conflicting transmission.',
      points:[
        'The first bit takes longer to propagate along the longer cable.',
        'Until that bit arrives, the distant station may sense an idle bus and start sending.'
      ]
    },
    {
      prompt:'Two PCs send to different servers at the same instant. Explain why this risks a collision on a half-duplex hub but is safe on separate full-duplex switch links.',
      points:[
        'A hub repeats signals across one shared collision domain, so the two transmissions can overlap.',
        'The switch receives the frames on separate links that can carry traffic in both directions.'
      ]
    }
  ],
  46:[
    {
      prompt:'A station on shared half-duplex Ethernet detects a collision as it starts sending. Explain why it sends a jam signal and later retries the whole frame.',
      points:[
        'The jam signal makes the collision detectable to other transmitting stations.',
        'The collision has corrupted the frame, so the receiver needs a complete replacement.'
      ]
    },
    {
      prompt:'After several collisions on shared half-duplex Ethernet, the stations choose random delays from a wider range. Explain how this can help one station send successfully.',
      points:[
        'A wider range makes it less likely that two stations choose the same retry slot.',
        'A later station can sense the earlier transmission and wait until the cable is free.'
      ]
    }
  ]
};

;
'use strict';

window.NetworkExplainC={
  48:[
    {
      prompt:'A scanner stores the last eight bits of its IPv4 address as 10000000. Explain why the setup form shows 128 in the last box.',
      points:[
        'Each box in dotted decimal shows the decimal value of one eight-bit group.',
        'Only the bit with place value 128 is set in 10000000.'
      ]
    },
    {
      prompt:'One log shows an IPv6 group as 00AF and another shows it as AF. Explain why both can represent the same group.',
      points:[
        'A full IPv6 group has four hexadecimal digits representing 16 bits.',
        'The two leading zeros can be omitted because they add nothing to the value.'
      ]
    }
  ],
  49:[
    {
      prompt:'A café tablet gets an address from a pool of private IPv4 addresses each time it joins Wi-Fi. Explain why this address can change and where it can be used.',
      points:[
        'Dynamic allocation can give the tablet a different free address when it reconnects.',
        'The private address works within the café network and is not routed on the public Internet.'
      ]
    },
    {
      prompt:'A games console uses a private IPv4 address at home. An online game sees the public address of the home router. Explain how the router handles the outgoing packet and the reply.',
      points:[
        'The router replaces the private source address with its public address.',
        'It uses a stored mapping to direct the reply back to the console.'
      ]
    }
  ],
  50:[
    {
      prompt:'A till at 10.2.4.6 uses the mask 255.255.255.0. Explain why it sends a packet for 10.2.5.6 to a router.',
      points:[
        'The mask gives different network addresses of 10.2.4.0 and 10.2.5.0.',
        'The router forwards packets between these two subnets.'
      ]
    },
    {
      prompt:'A studio uses the subnet 192.168.6.64 to 192.168.6.127. Explain why neither endpoint can be assigned to a workstation.',
      points:[
        '192.168.6.64 is the network address identifying the whole subnet.',
        '192.168.6.127 is the broadcast address for all hosts on that subnet.'
      ]
    }
  ],
  52:[
    {
      prompt:'A shop runs its catalogue in a private cloud. At busy times it moves some of the work to a public cloud. Explain why this arrangement is called a hybrid cloud.',
      points:[
        'It combines resources reserved for the shop with a service available to other customers.',
        'The clouds are linked so the shop can move work between them.'
      ]
    },
    {
      prompt:'A bank wants all 40 branches to share one cloud environment, with no other organisation allowed to use it. Explain which cloud model fits and why.',
      points:[
        'A private cloud reserves the environment for one organisation.',
        'The bank can grant all branches access while excluding users outside the bank.'
      ]
    }
  ],
  53:[
    {
      prompt:'A museum pays per GB stored and per GB downloaded. The collection stays the same size but visits double. Explain how its monthly bill could rise.',
      points:[
        'The storage charge stays the same because the museum keeps the same amount of data.',
        'More visitors downloading the exhibits can increase the data transfer charge.'
      ]
    },
    {
      prompt:'A weather station keeps adding readings to cloud storage. Explain how storage can grow without the team fitting new disks and what this means for a pay-per-GB bill.',
      points:[
        'The provider can allocate more storage to the station on demand.',
        'Keeping more readings increases the amount of storage the team pays for.'
      ]
    }
  ],
  54:[
    {
      prompt:'A theatre backs up ticket sales every hour. Explain why a recent backup alone cannot keep the box office selling tickets during a cloud server failure.',
      points:[
        'A backup holds saved data but cannot process new bookings by itself.',
        'A working server must take over and run the booking application.'
      ]
    },
    {
      prompt:'A cloud backup reports success every night. Describe how a photographer could check that yesterday’s pictures are recoverable without risking the originals.',
      points:[
        'Restore the backup into a separate folder to avoid overwriting the originals.',
        'Compare the restored pictures with the originals to check they are intact.'
      ]
    }
  ],
  56:[
    {
      prompt:'A radio station publishes an interview on a web page and sends a link by email. Explain how the Web and the Internet each help a listener read it.',
      points:[
        'The Internet carries data for both email delivery and access to the page.',
        'The Web lets the browser request the linked interview from a web server using HTTP or HTTPS.'
      ]
    },
    {
      prompt:'A pupil says every Internet service must use a web browser. Use a direct voice call between two Internet phones to explain the mistake.',
      points:[
        'The Internet can route packets carrying voice data between the phones.',
        'The phones use a calling protocol to exchange audio without fetching web pages.'
      ]
    }
  ],
  57:[
    {
      prompt:'A browser reaches the right server for museum.example but gets “Page not found” for /tours. Explain how DNS can have worked even though the page did not open.',
      points:[
        'DNS provided an IP address for the host museum.example.',
        'The web server could not find the resource at the requested path /tours.'
      ]
    },
    {
      prompt:'A publisher prints books.example on every cover. Explain how DNS lets it move the website to a new IP address without reprinting the covers.',
      points:[
        'The publisher updates the DNS record for books.example to point to the new IP address.',
        'A fresh lookup of the same printed name then gives the browser the new address.'
      ]
    }
  ],
  58:[
    {
      prompt:'A player switches to a lower bit rate when a train enters an area with poor reception. Explain how this can prevent pauses and give one possible cost to the viewer.',
      points:[
        'Each second of video needs fewer bits, so the slower link may still keep up with playback.',
        'The picture may lose detail as the player switches to a lower quality stream.'
      ]
    },
    {
      prompt:'Two pupils stream the same podcast. One player fills a larger buffer before starting. Explain one drawback at the start and one benefit during a short network outage.',
      points:[
        'At the same download speed, collecting more audio before playback means a longer initial wait.',
        'More audio is ready to play while the connection is down.'
      ]
    }
  ]
};

;
'use strict';

// Each skill keeps its two question slots across releases. Only the last
// self-check per slot belongs to progress. Free text lives in the dialog.
window.NetworkExplain=(()=>{
  const bank={...window.NetworkExplainA,...window.NetworkExplainB,...window.NetworkExplainC};
  const ids=Object.keys(bank).map(Number);
  const topics=window.GuestNetworks.topics;
  const skill=id=>topics[Math.floor(id/4)-6].skills[id%4].name;
  const topic=id=>Math.floor(id/4);
  const key=({id,index})=>2*id+index;
  const slots=[0,1].flatMap(index=>ids.map(id=>({id,index})));
  const validDay=n=>Number.isInteger(n)&&n>=0&&n<3000000;
  const validScore=n=>Number.isInteger(n)&&n>=-1&&n<=2;
  let dismiss;
  function clean(raw){
    const out={};
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return out;
    for(const item of slots){
      const k=key(item);
      if(!Object.hasOwn(raw,k))continue;
      const row=raw[k];
      if(validDay(row?.day)&&validScore(row.score))out[k]={day:row.day,score:row.score};
    }
    return out;
  }
  function record(state,item,day,score,save){
    if(!validDay(day)||!validScore(score)||!ids.includes(item?.id)||![0,1].includes(item.index))return false;
    const before=state.networkChecks;
    const rows=clean(before);
    if(rows[key(item)]?.day>day)return false;
    rows[key(item)]={day,score};
    state.networkChecks=rows;
    try{if(save())return true;}catch{}
    if(before===undefined)delete state.networkChecks;
    else state.networkChecks=before;
    return false;
  }
  function pending(state){
    const rows=clean(state.networkChecks);
    return slots.filter(item=>rows[key(item)]?.score<2)
      .sort((a,b)=>rows[key(a)].day-rows[key(b)].day);
  }
  // Mistakes offers immediate retries. The optional Today prompt gives the
  // learner a night away from the answer before asking for another attempt.
  function ready(state,today){
    if(!validDay(today))return null;
    const first=pending(state)[0];
    if(!first)return null;
    const day=state.networkChecks[key(first)].day;
    return day<today?{...first,day,name:skill(first.id)}:null;
  }
  function retry(launch,item,env){
    const current=ready(env.state,env.today());
    if(!current||current.id!==item?.id||current.index!==item.index||current.day!==item.day)return false;
    return open(launch,env,current,env.refresh,'today');
  }
  // Give yesterday's missed ideas priority. After a miss offer the other
  // scenario for that skill, without clearing the original retry.
  function choose(state,unit,day,previous,seen=new Set()){
    const rows=clean(state.networkChecks);
    const pool=slots.filter(item=>topic(item.id)===unit&&!seen.has(key(item))&&(!previous||key(item)!==key(previous)));
    const rank=item=>{
      const row=rows[key(item)];
      if(previous?.id===item.id&&rows[key(previous)]?.score<2&&row?.day!==day)return 0;
      if(!row)return 2;
      if(row.score<2)return row.day<day?1:3;
      return 4;
    };
    return pool.sort((a,b)=>rank(a)-rank(b)||(rows[key(a)]?.day??0)-(rows[key(b)]?.day??0))[0];
  }
  function picker(host,env){
    const {add,button,state,today,total,quick}=env;
    const toolbar=add(host,'div','explain-tools');
    const tabs=add(toolbar,'div','explain-switch');
    tabs.setAttribute('role','group');
    tabs.setAttribute('aria-label','Question type');
    const description=add(toolbar,'p');
    const grid=add(host,'section','grid explain-grid');
    const standard=button(tabs,'','Multiple choice',()=>select(false));
    const explain=button(tabs,'','Explain it',()=>select(true));
    const counters=[];
    const original=total.textContent;
    const summary=()=>{
      const rows=clean(state.networkChecks);
      for(const {unit,dots,score} of counters){
        let count=0;
        slots.filter(item=>topic(item.id)===unit).forEach((item,i)=>{
          const row=rows[key(item)];
          dots.children[i].className=row?.score===2?'ok':row?'retry':'';
          if(row?.score===2)count++;
        });
        score.textContent=count+' / 6';
      }
      total.textContent=Object.values(rows).filter(r=>r.score===2).length+' / '+slots.length+' complete';
    };
    function select(active,init=false){
      if(!init){
        if(active===!grid.hidden)return;
        try{history.replaceState(history.state,'',active?'#explain-it':'#chapter-2');}catch{}
      }
      standard.setAttribute('aria-pressed',!active);
      explain.setAttribute('aria-pressed',active);
      description.textContent=active?'Write a short answer. Check it against two key ideas.':'Three quick questions per topic.';
      grid.hidden=!active;
      quick.hidden=active;
      if(!active){total.textContent=original;return;}
      if(!counters.length)topics.slice(0,9).forEach((t,i)=>{
        const unit=i+6;
        const launch=button(grid,'unit','',()=>open(launch,env,choose(state,unit,today()),()=>{
          summary();env.changed?.();
        }));
        launch.setAttribute('aria-haspopup','dialog');
        add(launch,'span','number',String(i+1).padStart(2,'0'));
        const detail=add(launch,'span','detail');
        add(detail,'strong','',t.name);
        const row=add(detail,'span','sub'),dots=add(row,'span','line');
        for(let j=0;j<6;j++)add(dots,'i');
        counters.push({unit,dots,score:add(row,'span')});
        add(launch,'span','arrow','›').setAttribute('aria-hidden','true');
      });
      summary();
    }
    select(location.hash==='#explain-it',true);
    return ()=>{if(!grid.hidden)summary();};
  }
  function mistakes(host,env){
    const {add,button,state,report,returnFocus}=env;
    const group=add(host,'details','book-group explain-misses');
    const count=add(group,'summary');
    const list=add(group,'div');
    function refresh(focus){
      const entries=pending(state);
      const rows=clean(state.networkChecks);
      const active=list.contains(document.activeElement);
      const pos=Math.max(0,entries.findIndex(item=>focus&&key(item)===key(focus)));
      list.replaceChildren();
      group.hidden=!entries.length;
      count.textContent='Explain it · '+entries.length+' to revisit';
      report(entries.length>0,entries.length);
      for(const item of entries){
        const score=rows[key(item)].score;
        const row=add(list,'article','mistake');
        const line=add(row,'div','book-line');
        const label=add(line,'div');
        add(label,'strong','',skill(item.id));
        add(label,'small','book-date','Example '+(item.index+1)+' · '+(score===-1?'Answer viewed':score+' / 2 ideas'));
        const retry=button(line,'small-btn','Retry',()=>open(retry,env,item,()=>refresh(item),'book'));
        retry.setAttribute('aria-haspopup','dialog');
        retry.setAttribute('aria-label','Retry '+skill(item.id)+' example '+(item.index+1));
      }
      if(active){
        if(entries.length)list.querySelectorAll('button')[pos].focus({preventScroll:true});
        else returnFocus();
      }
    }
    refresh();
    return refresh;
  }
  function offer(host,env,unit){
    const launch=env.button(host,'primary','Explain it in your own words',()=>{
      open(launch,env,choose(env.state,unit,env.today()),()=>{});
    });
    launch.setAttribute('aria-haspopup','dialog');
  }
  function open(launch,env,first,refresh,source='topic'){
    const {add,button,state,save,today}=env;
    const cloud=window.ClassCloud,owner=cloud?.code;
    const live=()=>launch?.isConnected&&cloud===window.ClassCloud&&owner===cloud?.code&&
      !launch.closest('[inert],#app[hidden]');
    if(!first||!live()||dismiss||document.querySelector('dialog[open]'))return false;
    const panel=add(document.body,'dialog','explain-panel');
    panel.setAttribute('aria-labelledby','explain-title');
    const bar=add(panel,'div','explain-bar');
    const heading=add(bar,'strong');
    button(bar,'','Close',()=>finish(true));
    const sheet=add(panel,'div','explain-body');
    const seen=new Set();
    const watch=new MutationObserver(()=>{if(!live())finish(false);});
    let dirty=false;
    function finish(focus){
      if(dismiss!==finish)return;
      dismiss=null;
      watch.disconnect();
      if(panel.open)panel.close();
      panel.remove();
      if(focus&&live()){
        launch.focus({preventScroll:true});
        if(dirty||source==='today')refresh();
      }
    }
    dismiss=finish;
    watch.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','inert']});
    panel.onclose=()=>finish(true);
    function show(item){
      sheet.replaceChildren();
      seen.add(key(item));
      const {id,index}=item,q=bank[id][index];
      heading.textContent=skill(id);
      add(sheet,'div','explain-meta','EXPLAIN IT  ·  EXAMPLE '+(index+1)+'  /  2');
      const title=add(sheet,'h2','',q.prompt);
      window.ExamLayout?.preview(title);
      title.id='explain-title';
      title.tabIndex=-1;
      const field=add(sheet,'label','explain-field');
      add(field,'strong','','Your answer');
      const input=add(field,'textarea');
      input.autocomplete='off';
      input.spellcheck=false;
      input.rows=3;
      input.maxLength=600;
      input.placeholder='Write one or two sentences…';
      const note=add(sheet,'p','explain-note','Your words stay here. Only your self-check is saved.');
      const warning=add(sheet,'p','explain-error');
      warning.setAttribute('role','alert');
      const actions=add(sheet,'div','explain-actions');
      button(actions,'exit','I’m stuck',()=>reveal(true));
      const compare=button(actions,'primary','Compare answer',()=>reveal(false));
      compare.disabled=true;
      input.oninput=()=>{compare.disabled=!input.value.trim();};
      function mark(score){
        const ok=record(state,item,today(),score,save);
        dirty=dirty||ok;
        warning.textContent=ok?'':'Your self-check could not be saved.';
        return ok;
      }
      function reveal(stuck){
        if(!live()||!compare.isConnected||!stuck&&!input.value.trim())return;
        input.readOnly=true;
        if(!input.value.trim())field.remove();
        // Revealing a solution, even when interrupted, leaves a retry.
        const stored=mark(-1);
        actions.replaceChildren();
        note.remove();
        const review=document.createElement('div');
        review.className='explain-review';
        sheet.insertBefore(review,warning);
        const caption=add(review,'h3','',stuck?'Two key ideas':'Which ideas did you include?');
        caption.tabIndex=-1;
        if(!stuck)add(review,'p','explain-note','Tick each idea you covered, even in different words.');
        const boxes=q.points.map((point,i)=>{
          const line=add(review,stuck?'div':'label','explain-point');
          const box=add(line,stuck?'span':'input','',stuck?i+1:undefined);
          if(!stuck)box.type='checkbox';
          add(line,'span','',point);
          return box;
        });
        if(stuck)complete(-1,stored);
        else button(actions,'primary','Save self-check',()=>{
          if(!live()||!actions.querySelector('.primary')||review.dataset.complete)return;
          const score=boxes.filter(box=>box.checked).length;
          if(!mark(score))return;
          complete(score,true);
        });
        caption.focus({preventScroll:true});
        actions.scrollIntoView({block:'nearest'});
      }
      function complete(score,stored){
        const review=sheet.querySelector('.explain-review');
        review.dataset.complete='true';
        for(const box of review.querySelectorAll('input'))box.disabled=true;
        const banner=add(review,'div','explain-result');
        banner.setAttribute('role','status');
        if(score===2)banner.classList.add('full');
        const count=score===-1?'Example viewed':score+' / 2 ideas';
        const message=score===2?'Both ideas covered':count+(stored?' · Saved to Mistakes':'');
        add(banner,'strong','',message);
        actions.replaceChildren();
        const next=source==='topic'?choose(state,topic(id),today(),item,seen):null;
        if(next){
          const other=score<2&&next.id===id;
          button(actions,'exit','Done',()=>finish(true));
          button(actions,'primary',other?'Try a similar one':'Next question',()=>{if(live())show(next);});
        }else{
          if(source==='topic'){
            const rows=clean(state.networkChecks);
            const count=slots.filter(entry=>topic(entry.id)===topic(id)&&rows[key(entry)]?.score===2).length;
            add(banner,'span','',count===6?'Topic complete · 6 / 6':count+' / 6 explanations complete');
          }
          button(actions,'primary',source==='book'?'Back to mistakes':'Done',()=>finish(true));
        }
        actions.querySelector('.primary').focus({preventScroll:true});
        actions.scrollIntoView({block:'nearest'});
      }
      sheet.scrollTop=0;
      title.focus({preventScroll:true});
    }
    panel.showModal();
    show(first);
    return true;
  }
  return Object.freeze({picker,clean,pending,ready,retry,record,choose,mistakes,offer,stop:()=>dismiss?.(false)});
})();

;
'use strict';

// One quick transfer per skill in the public Chapter 1 bank, positions 0–11.
window.RepairBits=Object.freeze([
  {
    prompt:'A file uses 1,010 bytes. One kB holds 1,000 bytes and one KiB holds 1,024 bytes. Which size limit allows this file?',
    options:['1 kB','1 KiB'],key:1,
    why:'The file exceeds 1 kB by 10 bytes. A limit of 1 KiB leaves 14 bytes free.'
  },
  {
    prompt:'Which unsigned 8-bit pattern represents denary 9?',
    options:['00001001','10010000'],key:0,
    why:'9 is 8 + 1. Set those two bits and fill the unused places on the left with zeros.'
  },
  {
    prompt:'Write the binary byte 0011 1010 as two hexadecimal digits. The hex digit A means 10.',
    options:['A3','3A'],key:1,
    why:'Read the groups from left to right. The first group gives 3 and the second gives 10, written A.'
  },
  {
    prompt:'A display stores 24 in 8421 BCD, using four bits per decimal digit. Which pattern does it store?',
    options:['0001 1000','0010 0100'],key:1,
    why:'Encode the digits separately. The 2 gives 0010 and the 4 gives 0100. Ordinary binary uses 0001 1000 for 24.'
  },
  {
    prompt:'In four bits, +6 is 0110. Which pattern represents −6 in one’s complement?',
    options:['1001','1010'],key:0,
    why:'One’s complement flips every bit of 0110 to give 1001. Adding one more would give two’s complement.'
  },
  {
    prompt:'To write −3 in four-bit two’s complement, you flip 0011 to get 1100. What do you store?',
    options:['1101','1100'],key:0,
    why:'Two’s complement needs one more step after flipping the bits. Add 1 to 1100 to get 1101.'
  },
  {
    prompt:'A four-bit two’s complement register holds 1001. What signed denary value does it store?',
    options:['−1','−7'],key:1,
    why:'The leading 1 has a weight of −8. The last bit adds 1, giving −8 + 1 = −7.'
  },
  {
    prompt:'A four-bit two’s complement adder can store −8 to +7. Does adding +5 and +4 cause signed overflow?',
    options:['Yes','No'],key:0,
    why:'The exact sum is +9. It exceeds the largest signed value, +7, so overflow occurs.'
  },
  {
    prompt:'Capital letters have consecutive ASCII codes in alphabetical order. If A is 1000001, which 7-bit code represents B?',
    options:['1000010','1000011'],key:0,
    why:'B is one place after A. Adding 1 to 1000001 carries into the next bit and gives 1000010.'
  },
  {
    prompt:'Lowercase ASCII codes increase by one in alphabetical order. If p has code 112, which letter has code 111?',
    options:['q','o'],key:1,
    why:'The target code is one lower. Move back one letter from p to o.'
  },
  {
    prompt:'A UTF-8 label reads B£B. Each B uses 1 byte and £ uses 2 bytes. How many data bytes does it need?',
    options:['3 bytes','4 bytes'],key:1,
    why:'The three characters use different amounts of space. Count the bytes for each one to get 1 + 2 + 1 = 4.'
  },
  {
    prompt:'Three packed 7-bit ASCII codes occupy 21 bits. Each byte holds 8 bits. How many whole bytes do you need?',
    options:['3 bytes','2 bytes'],key:0,
    why:'Two bytes hold only 16 bits. The remaining 5 bits need a third byte, with 3 bits left for padding.'
  }
].map(item=>Object.freeze({...item,options:Object.freeze(item.options)})));

;
'use strict';

// Chapter 1 skills 12–23, in the same order as the practice menu.
window.RepairMedia = Object.freeze([
  {
    prompt: 'A badge uses 4 colours plus a separate code for transparent pixels. What is the minimum fixed number of bits per pixel?',
    options: ['2 bits', '3 bits'],
    key: 1,
    why: 'Each pixel needs one of 5 codes. Two bits give only 4 codes. Three bits give 8.'
  },
  {
    prompt: 'A vector file contains only a 4-byte header and two stars stored at 3 bytes each. How large is the file?',
    options: ['10 bytes', '14 bytes'],
    key: 0,
    why: 'Both stars share one file header. The total is 4 + 2 × 3 = 10 bytes.'
  },
  {
    prompt: 'A bitmap file contains a 1-byte header and 4 uncompressed pixels at 4 bits each, with no padding. How large is the file?',
    options: ['3 bytes', '17 bytes'],
    key: 0,
    why: 'The pixels use 4 × 4 = 16 bits, or 2 bytes. The header adds 1 byte for a total of 3 bytes.'
  },
  {
    prompt: 'A 6-byte bitmap file has a 2-byte header. The rest holds 16 uncompressed pixels with no padding. What is the fixed colour depth?',
    options: ['3 bits per pixel', '2 bits per pixel'],
    key: 1,
    why: 'Removing the header leaves 4 bytes, or 32 bits. Dividing 32 bits by 16 pixels gives 2 bits per pixel.'
  },
  {
    prompt: 'A recorder with 1 channel uses all 3-bit codes from 000 to 111 for sample amplitudes. How many levels can it represent?',
    options: ['8 levels', '7 levels'],
    key: 0,
    why: 'Each bit has two choices, giving 2 × 2 × 2 = 8 levels. The code 000 counts as a level too.'
  },
  {
    prompt: 'A recorder has 2 channels, left and right. Each records 3 samples per ms. How many samples are on the right channel after 2 ms?',
    options: ['12 samples', '6 samples'],
    key: 1,
    why: 'The right channel alone takes 3 × 2 = 6 samples. Counting both channels would give 12.'
  },
  {
    prompt: 'A clip has 2 channels. Each holds 3 samples at 16 bits per sample. How many bytes do all the uncompressed samples use?',
    options: ['6 bytes', '12 bytes'],
    key: 1,
    why: 'Each 16-bit sample uses 2 bytes. There are 2 × 3 = 6 samples across both channels, so they use 12 bytes.'
  },
  {
    prompt: 'A clip with 1 channel contains 8,000 bytes of uncompressed audio at 4,000 samples per second and 16 bits per sample. How long is it?',
    options: ['1 second', '2 seconds'],
    key: 0,
    why: 'Each sample uses 2 bytes. One second takes 4,000 × 2 = 8,000 bytes, exactly the size of the clip.'
  },
  {
    prompt: 'Run-length encoding stores each run as a pair (count, symbol). How many pairs are needed for AABBBA?',
    options: ['2 pairs', '3 pairs'],
    key: 1,
    why: 'Only adjacent copies share a run. The runs are AA, BBB and A, so the final A needs a third pair.'
  },
  {
    prompt: 'One run-length code takes 1 byte and can store up to 4 identical pixels. What is the minimum size for a row of 9 identical pixels?',
    options: ['3 bytes', '2 bytes'],
    key: 0,
    why: 'Two codes cover at most 8 pixels. Splitting the row into runs of 4, 4 and 1 uses 3 bytes.'
  },
  {
    prompt: 'A compressed file contains only four 1-byte codes and one 3-byte dictionary. How large is the complete file?',
    options: ['7 bytes', '4 bytes'],
    key: 0,
    why: 'The codes take 4 bytes. The file also stores the dictionary once, bringing the total to 7 bytes.'
  },
  {
    prompt: 'Compression reduces a file from 12 bytes to 3 bytes. What percentage of the original size is saved?',
    options: ['25%', '75%'],
    key: 1,
    why: 'Compression saves 9 of the original 12 bytes. That is 75% saved, leaving 25% of the original size.'
  }
].map(row => Object.freeze({...row, options: Object.freeze(row.options)})));

;
'use strict';

// Only the bank key and the validated response are used for the comparison.
// Match a pattern, never infer what a student was thinking from one number.
window.RepairCoach=((data)=>{
  const checks=[...window.RepairBits,...window.RepairMedia];
  function normalise(q,raw){
    let v=raw.normalize('NFKC').replaceAll('−','-').trim();
    if(q.format==='letter'){
      if(!/^[a-zA-Z]$/.test(v))throw Error('Enter one letter using the correct case.');
      return v;
    }
    if(['binary','hex'].includes(q.format)){
      const bin=q.format==='binary';
      const valid=bin?/^(?:0b)?[01](?: *[01])*$/i:/^(?:0x)?[0-9a-f]+$/i;
      const digits=v.replace(bin?/^0b/i:/^0x/i,'').replaceAll(' ','');
      if(!valid.test(v)||digits.length!==q.answer.length)throw Error('Enter '+q.answer.length+' '+(bin?'binary':'hexadecimal')+' digits, including any leading zeros.');
      return digits.toUpperCase();
    }
    if(q.unit==='%')v=v.replace(/ *%$/,'');
    if(!/^[+-]?(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+|[0-9]{1,3}(?: [0-9]{3})+)(?:\.0+)?$/.test(v))throw Error('Enter a whole number without units.');
    const digits=v.replace(/[ ,]/g,'').replace(/\.0+$/,'');
    const n=Number(digits);
    return Number.isSafeInteger(n)?String(n):digits;
  }
  function row(id,index){
    if(!Number.isInteger(id)||!Number.isInteger(index))return;
    return data?.matches[id]?.[index];
  }
  function valid(id,index,code){
    const candidates=row(id,index);
    return !!candidates&&typeof code==='string'&&Object.hasOwn(data.guides,code)&&
      Object.values(candidates).includes(code);
  }
  function match(id,index,answer){
    const candidates=row(id,index);
    if(!candidates||typeof answer!=='string'||!Object.hasOwn(candidates,answer))return;
    const code=candidates[answer];
    if(valid(id,index,code))return code;
  }
  function exercise(id,index,code){
    if(!row(id,index))return;
    return valid(id,index,code)?data.guides[code]:checks[id];
  }
  function display(item,value){
    if(item.format==='binary'&&/\bBCD\b/.test(item.prompt)&&value.length%4===0)return value.replace(/(.{4})(?=.)/g,'$1 ');
    if(item.format!=='denary'||!item.unit||item.unit==='denary')return value;
    return value+(item.unit==='%'?'':' ')+item.unit;
  }

  // This is an optional, separate question. It never calls the grading,
  // saving or navigation handlers for the original attempt.
  function step(host,q,{add,button,terms},label){
    const wrap=add(host,'details','repair-step');
    const caption=add(wrap,'summary','',label||'Try one quick check');
    const body=add(wrap,'div','repair-inner');
    const prompt=add(body,'p','repair-prompt');
    if(terms)terms(prompt,q.prompt);
    else if(window.ExamLayout)window.ExamLayout.render(prompt,q.prompt);
    else prompt.textContent=q.prompt;
    const long=q.options.some(option=>option.length>25);
    const choices=add(body,'div',long?'repair-choices repair-choices-long':'repair-choices');
    choices.setAttribute('role','group');
    choices.setAttribute('aria-label',q.prompt);
    const note=add(body,'div','repair-note');
    note.setAttribute('role','status');
    const controls=q.options.map((option,i)=>button(choices,'repair-option',option,()=>{
      if(controls[i].disabled)return;
      const right=i===q.key;
      for(const [j,el] of controls.entries()){
        el.disabled=true;
        if(j===i)el.classList.add('is-picked');
        if(j===q.key)el.classList.add('is-answer');
        else if(!right)el.classList.add('is-miss');
      }
      caption.textContent='Quick check complete';
      const key=add(note,'strong','',right?'Correct':'Answer · '+q.options[q.key]);
      window.ExamLayout?.option(key,q.prompt);
      const reason=add(note,'p');
      if(terms)terms(reason,q.why);
      else reason.textContent=q.why;
      note.tabIndex=-1;
      note.focus({preventScroll:true});
      note.scrollIntoView({block:'nearest'});
    }));
    for(const option of controls)window.ExamLayout?.option(option,q.prompt);
  }

  function compare(block,item,answer,helpers){
    const {add}=helpers;
    const strip=add(block,'div','repair-compare');
    const digits=['binary','hex'].includes(item.format)&&answer.length===item.answer.length;
    if(digits){
      const positions=Array.from(answer,(_,i)=>i).filter(i=>answer[i]!==item.answer[i]);
      strip.setAttribute('role','group');
      strip.setAttribute('aria-label','Different digits from the left · '+positions.map(i=>i+1).join(', '));
    }
    for(const [label,value] of [['Your answer',answer],['Correct answer',item.answer]]){
      const cell=add(strip,'div','repair-value');
      add(cell,'span','',label);
      if(!digits){
        add(cell,'strong','',display(item,value));continue;
      }
      const word=add(cell,'strong','repair-word');
      for(const [i,digit] of Array.from(value).entries()){
        if(i&&i%4===0&&item.format==='binary'&&/\bBCD\b/.test(item.prompt))word.append(' ');
        if(answer[i]===item.answer[i])word.append(digit);
        else add(word,'mark','',digit);
      }
    }
  }

  function feedback(block,{id,index,item,answer,code},helpers){
    const {add,terms}=helpers;
    const q=exercise(id,index,code);
    if(!q)return false;
    block.classList.add('repair-feedback');
    if(answer!==undefined)compare(block,item,answer,helpers);
    else {
      const value=add(block,'strong','repair-answer','Correct answer · '+display(item,item.answer));
      window.ExamLayout?.answer(value,item);
    }
    if(q.tip&&answer!==undefined)add(block,'p','repair-tip',q.tip);
    terms(add(block,'p','repair-working'),item.explanation);
    step(block,q,helpers,answer===undefined&&q.title?'Quick check · '+q.title:'');
    return true;
  }
  function revisit(host,id,index,code,helpers){
    const q=exercise(id,index,code);
    if(!q)return;
    step(host,q,helpers,q.title?'Quick check · '+q.title:'');
  }
  return Object.freeze({normalise,match,valid,exercise,display,compare,feedback,revisit,step});
})({"matches":[[{"0":"same_prefix","24":"one_block","4096":"binary_total","4000":"decimal_total"},{"0":"same_prefix","24":"one_block","8192":"binary_total","8000":"decimal_total"},{"0":"same_prefix","24":"one_block","10240":"binary_total","10000":"decimal_total"},{"0":"same_prefix","24":"one_block","2048":"binary_total","2000":"decimal_total"},{"0":"same_prefix","24":"one_block","3072":"binary_total","3000":"decimal_total"},{"0":"same_prefix","1024":"binary_total","1000":"decimal_total"},{"0":"same_prefix","24":"one_block","20480":"binary_total","20000":"decimal_total"},{"0":"same_prefix","24":"one_block","5120":"binary_total","5000":"decimal_total"},{"0":"same_prefix","24":"one_block","6144":"binary_total","6000":"decimal_total"}],[{"00010100":"reverse_byte","01000000":"bcd_for_binary"},{"00011110":"reverse_byte"},{"11011000":"reverse_byte","00100111":"bcd_for_binary"},{"11101010":"reverse_byte","10000111":"bcd_for_binary"},{"01010110":"reverse_byte"},{"10001001":"reverse_byte"},{"11110000":"reverse_byte","00010101":"bcd_for_binary"},{"10110111":"reverse_byte"},{"00100001":"reverse_byte"},{"01010000":"reverse_byte","00010000":"bcd_for_binary"},{"00111101":"reverse_byte"},{"00110000":"reverse_byte","00010010":"bcd_for_binary"},{"11111101":"reverse_byte"},{"11001010":"reverse_byte","10000011":"bcd_for_binary"},{"11100101":"reverse_byte"},{"00010101":"reverse_byte"}],[{"C6":"swapped_nibbles","36":"reversed_hex"},{"A2":"swapped_nibbles","54":"reversed_hex"},{"E5":"swapped_nibbles","7A":"reversed_hex"},{"AE":"swapped_nibbles","57":"reversed_hex"},{"EB":"swapped_nibbles","7D":"reversed_hex"},{"D0":"swapped_nibbles","B0":"reversed_hex"},{"BC":"swapped_nibbles","D3":"reversed_hex"},{"F8":"swapped_nibbles","F1":"reversed_hex"},{"C0":"swapped_nibbles","30":"reversed_hex"},{"C1":"swapped_nibbles","38":"reversed_hex"},{"C8":"swapped_nibbles","31":"reversed_hex"},{"55":"reversed_hex"},{"B0":"swapped_nibbles","D0":"reversed_hex"},{"B6":"swapped_nibbles","D6":"reversed_hex"},{"DF":"swapped_nibbles","BF":"reversed_hex"},{"BD":"swapped_nibbles"}],[{"00010000":"whole_bcd","01100001":"swapped_bcd"},{"01010010":"whole_bcd","00101000":"swapped_bcd"},{"00111011":"whole_bcd","10010101":"swapped_bcd"},{"00010101":"whole_bcd","00010010":"swapped_bcd"},{"01010101":"whole_bcd","01011000":"swapped_bcd"},{"01011011":"whole_bcd","00011001":"swapped_bcd"},{"01011000":"whole_bcd"},{"00010111":"whole_bcd","00110010":"swapped_bcd"},{"00111000":"whole_bcd","01100101":"swapped_bcd"},{"01001110":"whole_bcd","10000111":"swapped_bcd"},{"01001001":"whole_bcd","00110111":"swapped_bcd"},{"00011001":"whole_bcd","01010010":"swapped_bcd"},{"00101000":"whole_bcd","00000100":"swapped_bcd"},{"00010100":"whole_bcd","00000010":"swapped_bcd"},{"00111100":"whole_bcd","00000110":"swapped_bcd"},{}],[{"10011111":"extra_one","11100001":"ones_sign","01100001":"ones_positive"},{"10000100":"extra_one","11111100":"ones_sign","01111100":"ones_positive"},{"10100110":"extra_one","11011010":"ones_sign","01011010":"ones_positive"},{"10111101":"extra_one","11000011":"ones_sign","01000011":"ones_positive"},{"10001000":"extra_one","11111000":"ones_sign","01111000":"ones_positive"},{"11100010":"extra_one","10011110":"ones_sign","00011110":"ones_positive"},{"11011010":"extra_one","10100110":"ones_sign","00100110":"ones_positive"},{"10101111":"extra_one","11010001":"ones_sign","01010001":"ones_positive"},{"11100110":"extra_one","10011010":"ones_sign","00011010":"ones_positive"},{"11111101":"extra_one","10000011":"ones_sign","00000011":"ones_positive"},{"11010111":"extra_one","10101001":"ones_sign","00101001":"ones_positive"},{"11011100":"extra_one","10100100":"ones_sign","00100100":"ones_positive"},{"11110110":"extra_one","10001010":"ones_sign","00001010":"ones_positive"},{"11111100":"extra_one","10000100":"ones_sign","00000100":"ones_positive"},{"11101110":"extra_one","10010010":"ones_sign","00010010":"ones_positive"},{"11111110":"extra_one","10000010":"ones_sign","00000010":"ones_positive"}],[{"11000011":"missing_one","10111100":"sign_magnitude","00111100":"positive_bits"},{"11100111":"missing_one","10011000":"sign_magnitude","00011000":"positive_bits"},{"10110011":"missing_one","11001100":"sign_magnitude","01001100":"positive_bits"},{"11111011":"missing_one","10000100":"sign_magnitude","00000100":"positive_bits"},{"11000101":"missing_one","10111010":"sign_magnitude","00111010":"positive_bits"},{"11101010":"missing_one","10010101":"sign_magnitude","00010101":"positive_bits"},{"11010001":"missing_one","10101110":"sign_magnitude","00101110":"positive_bits"},{"10001110":"missing_one","11110001":"sign_magnitude","01110001":"positive_bits"},{"11110110":"missing_one","10001001":"sign_magnitude","00001001":"positive_bits"},{"11000001":"missing_one","10111110":"sign_magnitude","00111110":"positive_bits"},{"11110011":"missing_one","10001100":"sign_magnitude","00001100":"positive_bits"},{"10000110":"missing_one","11111001":"sign_magnitude","01111001":"positive_bits"},{"10001000":"missing_one","11110111":"sign_magnitude","01110111":"positive_bits"},{"11001010":"missing_one","10110101":"sign_magnitude","00110101":"positive_bits"},{"10010110":"missing_one","11101001":"sign_magnitude","01101001":"positive_bits"},{"10000001":"missing_one","11111110":"sign_magnitude","01111110":"positive_bits"}],[{"216":"unsigned_register","-88":"sign_only","88":"drop_sign"},{"193":"unsigned_register","-65":"sign_only","65":"drop_sign"},{"218":"unsigned_register","-90":"sign_only","90":"drop_sign"},{"153":"unsigned_register","-25":"sign_only","25":"drop_sign"},{"219":"unsigned_register","-91":"sign_only","91":"drop_sign"},{"173":"unsigned_register","-45":"sign_only","45":"drop_sign"},{"162":"unsigned_register","-34":"sign_only","34":"drop_sign"},{"224":"unsigned_register","-96":"sign_only","96":"drop_sign"},{"155":"unsigned_register","-27":"sign_only","27":"drop_sign"},{"183":"unsigned_register","-55":"sign_only","55":"drop_sign"},{"191":"unsigned_register","-63":"sign_only","63":"drop_sign"},{"243":"unsigned_register","-115":"sign_only","115":"drop_sign"},{"130":"unsigned_register","-2":"sign_only","2":"drop_sign"},{"215":"unsigned_register","-87":"sign_only","87":"drop_sign"},{"221":"unsigned_register","-93":"sign_only","93":"drop_sign"},{"190":"unsigned_register","-62":"sign_only","62":"drop_sign"}],[{"208":"unsigned_sum","-80":"sign_only","127":"saturate_sum"},{"128":"unsigned_sum","0":"sign_only","127":"saturate_sum"},{"144":"unsigned_sum","-16":"sign_only","127":"saturate_sum"},{"224":"unsigned_sum","-96":"sign_only","127":"saturate_sum"},{"208":"unsigned_sum","-80":"sign_only","127":"saturate_sum"},{"184":"unsigned_sum","-56":"sign_only","127":"saturate_sum"},{"200":"unsigned_sum","-72":"sign_only","127":"saturate_sum"},{"128":"unsigned_sum","0":"sign_only","127":"saturate_sum"},{"160":"unsigned_sum","-32":"sign_only","127":"saturate_sum"},{"216":"unsigned_sum","-88":"sign_only","127":"saturate_sum"},{"216":"unsigned_sum","-88":"sign_only","127":"saturate_sum"},{"208":"unsigned_sum","-80":"sign_only","127":"saturate_sum"},{"176":"unsigned_sum","-48":"sign_only","127":"saturate_sum"},{"200":"unsigned_sum","-72":"sign_only","127":"saturate_sum"},{"128":"unsigned_sum","0":"sign_only","127":"saturate_sum"},{"136":"unsigned_sum","-8":"sign_only","127":"saturate_sum"}],[{"1001111":"ascii_start","0001010":"ascii_offset","1111001":"ascii_lower"},{"1001001":"ascii_start","0001000":"ascii_offset","1110001":"ascii_lower"},{"1010000":"ascii_start","0001000":"ascii_offset","1111000":"ascii_lower"},{"1000100":"ascii_start","0010110":"ascii_offset","1111010":"ascii_lower"},{"1010011":"ascii_start","0000001":"ascii_offset","1110100":"ascii_lower"},{"1001101":"ascii_start","0000101":"ascii_offset","1110010":"ascii_lower"},{"1010010":"ascii_start","0001000":"ascii_offset","1111010":"ascii_lower"},{"1000100":"ascii_start","0001011":"ascii_offset","1101111":"ascii_lower"},{"1000110":"ascii_start","0000101":"ascii_offset","1101011":"ascii_lower"},{"1000111":"ascii_start","0001010":"ascii_offset","1110001":"ascii_lower"},{"1010001":"ascii_start","0000111":"ascii_offset","1111000":"ascii_lower"},{"1001100":"ascii_start","0001001":"ascii_offset","1110101":"ascii_lower"},{"1000001":"ascii_start","0000010":"ascii_offset","1100011":"ascii_lower"},{"1010011":"ascii_start","0000110":"ascii_offset","1111001":"ascii_lower"},{"1001001":"ascii_start","0001010":"ascii_offset","1110011":"ascii_lower"},{"1001111":"ascii_start","0001001":"ascii_offset","1111000":"ascii_lower"}],[{"D":"ascii_upper","c":"ascii_before"},{"S":"ascii_upper","r":"ascii_before"},{"Q":"ascii_upper","p":"ascii_before"},{"X":"ascii_upper","w":"ascii_before"},{"L":"ascii_upper","k":"ascii_before"},{"H":"ascii_upper","g":"ascii_before"},{"W":"ascii_upper","v":"ascii_before"},{"B":"ascii_upper","a":"ascii_before"},{"G":"ascii_upper","f":"ascii_before"},{"T":"ascii_upper","s":"ascii_before"},{"Y":"ascii_upper","x":"ascii_before"},{"K":"ascii_upper","j":"ascii_before"},{"M":"ascii_upper","l":"ascii_before"},{"Z":"ascii_upper","y":"ascii_before"},{"N":"ascii_upper","m":"ascii_before"},{"C":"ascii_upper","b":"ascii_before"}],[{"7":"count_chars","14":"double_chars","21":"all_triple","9":"only_han","4":"only_ascii"},{"17":"count_chars","34":"double_chars","51":"all_triple","18":"only_han","11":"only_ascii"},{"8":"count_chars","24":"all_triple","12":"only_han","4":"only_ascii"},{"18":"double_chars","27":"all_triple","6":"only_ascii"},{"12":"count_chars","24":"double_chars","36":"all_triple","6":"only_han","10":"only_ascii"},{"10":"count_chars","30":"all_triple","15":"only_han","5":"only_ascii"},{"24":"double_chars","36":"all_triple","8":"only_ascii"},{"13":"count_chars","26":"double_chars","39":"all_triple","3":"only_han","12":"only_ascii"},{"10":"count_chars","20":"double_chars","30":"all_triple","9":"only_han","7":"only_ascii"},{"7":"count_chars","14":"double_chars","21":"all_triple","6":"only_han","5":"only_ascii"},{"17":"count_chars","34":"double_chars","51":"all_triple","15":"only_han","12":"only_ascii"},{"5":"count_chars","10":"double_chars","15":"all_triple","3":"only_han","4":"only_ascii"},{"11":"count_chars","22":"double_chars","33":"all_triple","9":"only_han","8":"only_ascii"},{"9":"count_chars","18":"double_chars","27":"all_triple","3":"only_han","8":"only_ascii"},{"8":"count_chars","16":"double_chars","24":"all_triple","3":"only_han","7":"only_ascii"},{"14":"count_chars","28":"double_chars","42":"all_triple","18":"only_han","8":"only_ascii"}],[{"20":"pack_floor","161":"pack_bits","23":"byte_each"},{"22":"pack_floor","182":"pack_bits","26":"byte_each"},{"26":"pack_floor","210":"pack_bits","30":"byte_each"},{"27":"pack_floor","217":"pack_bits","31":"byte_each"},{"13":"pack_floor","105":"pack_bits","15":"byte_each"},{"16":"pack_floor","133":"pack_bits","19":"byte_each"},{"12":"pack_floor","98":"pack_bits","14":"byte_each"},{"18":"pack_floor","147":"pack_bits","21":"byte_each"},{"24":"pack_floor","196":"pack_bits","28":"byte_each"},{"11":"pack_floor","91":"pack_bits","13":"byte_each"},{"19":"pack_floor","154":"pack_bits","22":"byte_each"},{"8":"pack_floor","70":"pack_bits","10":"byte_each"},{"14":"pack_floor","119":"pack_bits","17":"byte_each"},{"23":"pack_floor","189":"pack_bits","27":"byte_each"},{"7":"pack_floor","63":"pack_bits","9":"byte_each"},{"21":"pack_floor","175":"pack_bits","25":"byte_each"}],[{"17":"colour_count","4":"depth_floor"},{"32":"colour_count","6":"depth_extra"},{"34":"colour_count","5":"depth_floor"},{"93":"colour_count","6":"depth_floor"},{"33":"colour_count","5":"depth_floor"},{"5":"colour_count","2":"depth_floor"},{"128":"colour_count","8":"depth_extra"},{"55":"colour_count","5":"depth_floor"},{"65":"colour_count","6":"depth_floor"},{"64":"colour_count","7":"depth_extra"},{"4":"colour_count","3":"depth_extra"},{"8":"colour_count","4":"depth_extra"},{"13":"colour_count","3":"depth_floor"},{"10":"colour_count","3":"depth_floor"},{"129":"colour_count","7":"depth_floor"},{"23":"colour_count","4":"depth_floor"}],[{"18":"omit_header","33":"omit_fill","90":"repeat_header","6":"one_record"},{"54":"omit_header","52":"omit_fill","150":"repeat_header","9":"one_record"},{"60":"omit_header","72":"omit_fill","156":"repeat_header","15":"one_record"},{"45":"omit_header","54":"omit_fill","165":"repeat_header","9":"one_record"},{"18":"omit_header","17":"omit_fill","42":"repeat_header","6":"one_record"},{"75":"omit_header","84":"omit_fill","195":"repeat_header","15":"one_record"},{"45":"omit_header","68":"omit_fill","141":"repeat_header","15":"one_record"},{"30":"omit_header","23":"omit_fill","70":"repeat_header","6":"one_record"},{"18":"omit_header","20":"omit_fill","34":"repeat_header","9":"one_record"},{"24":"omit_header","44":"omit_fill","152":"repeat_header","6":"one_record"},{"45":"omit_header","62":"omit_fill","205":"repeat_header","9":"one_record"},{"36":"omit_header","50":"omit_fill","228":"repeat_header","6":"one_record"},{"24":"omit_header","36":"omit_fill","120":"repeat_header","6":"one_record"},{"18":"omit_header","41":"omit_fill","114":"repeat_header","6":"one_record"},{"45":"omit_header","60":"omit_fill","117":"repeat_header","15":"one_record"},{"12":"omit_header","38":"omit_fill","76":"repeat_header","6":"one_record"}],[{"6":"omit_header","64":"pixels_bits","48":"bitmap_bits","8":"header_as_bits"},{"14":"omit_header","144":"pixels_bits","112":"bitmap_bits","18":"header_as_bits"},{"14":"omit_header","120":"pixels_bits","112":"bitmap_bits","15":"header_as_bits"},{"2":"omit_header","24":"pixels_bits","16":"bitmap_bits","3":"header_as_bits"},{"8":"omit_header","88":"pixels_bits","64":"bitmap_bits","11":"header_as_bits"},{"32":"omit_header","264":"pixels_bits","256":"bitmap_bits","33":"header_as_bits"},{"5":"omit_header","64":"pixels_bits","40":"bitmap_bits","8":"header_as_bits"},{"6":"omit_header","72":"pixels_bits","48":"bitmap_bits","9":"header_as_bits"},{"56":"omit_header","480":"pixels_bits","448":"bitmap_bits","60":"header_as_bits"},{"20":"omit_header","192":"pixels_bits","160":"bitmap_bits","24":"header_as_bits"},{"40":"omit_header","328":"pixels_bits","320":"bitmap_bits","41":"header_as_bits"},{"64":"omit_header","528":"pixels_bits","512":"bitmap_bits","66":"header_as_bits"},{"4":"omit_header","64":"pixels_bits","32":"bitmap_bits","8":"header_as_bits"},{"16":"omit_header","152":"pixels_bits","128":"bitmap_bits","19":"header_as_bits"},{"64":"omit_header","544":"pixels_bits","512":"bitmap_bits","68":"header_as_bits"},{"64":"omit_header","536":"pixels_bits","512":"bitmap_bits","67":"header_as_bits"}],[{"112":"depth_total","14":"depth_size"},{"1":"depth_bytes","512":"depth_total","64":"depth_size"},{"128":"depth_total","16":"depth_size"},{"3":"depth_bytes","576":"depth_total","72":"depth_size"},{"1":"depth_bytes","192":"depth_total","24":"depth_size"},{"16":"depth_total","2":"depth_size"},{"2":"depth_bytes","256":"depth_total","32":"depth_size"},{"3":"depth_bytes","768":"depth_total","96":"depth_size"},{"112":"depth_total","14":"depth_size"},{"56":"depth_total","7":"depth_size"},{"160":"depth_total","20":"depth_size"},{"112":"depth_total","14":"depth_size"},{"56":"depth_total","7":"depth_size"},{"1":"depth_bytes","320":"depth_total","40":"depth_size"},{"3":"depth_bytes","384":"depth_total","48":"depth_size"},{"128":"depth_total","16":"depth_size"}],[{"15":"highest_code","4":"bits_for_levels"},{"511":"highest_code","9":"bits_for_levels"},{"255":"highest_code","8":"bits_for_levels"},{"1023":"highest_code","10":"bits_for_levels"},{"7":"highest_code","3":"bits_for_levels"},{"31":"highest_code","5":"bits_for_levels"},{"3":"highest_code","2":"bits_for_levels"},{"63":"highest_code","6":"bits_for_levels"},{"127":"highest_code","7":"bits_for_levels"}],[{"240":"both_channels","120000":"sample_scale"},{"144":"both_channels","72000":"sample_scale"},{"128":"both_channels","64000":"sample_scale"},{"160":"both_channels","80000":"sample_scale"},{"96":"both_channels","48000":"sample_scale"},{"100":"both_channels","50000":"sample_scale"},{"72":"both_channels","36000":"sample_scale"},{"40":"both_channels","20000":"sample_scale"},{"200":"both_channels","100000":"sample_scale"},{"400":"both_channels","200000":"sample_scale"},{"120":"both_channels","60000":"sample_scale"},{"160":"both_channels","80000":"sample_scale"},{"96":"both_channels","48000":"sample_scale"},{"320":"both_channels","160000":"sample_scale"},{"48":"both_channels","24000":"sample_scale"},{"160":"both_channels","80000":"sample_scale"}],[{"16":"mono_only","256":"audio_bits"},{"480":"mono_only","7680":"audio_bits","60":"no_depth","120":"divide_twice"},{"80":"mono_only","1280":"audio_bits","10":"no_depth","20":"divide_twice"},{"200":"mono_only","3200":"audio_bits"},{"120":"mono_only","1920":"audio_bits"},{"200":"mono_only","3200":"audio_bits","25":"no_depth","50":"divide_twice"},{"240":"mono_only","3840":"audio_bits"},{"64":"mono_only","1024":"audio_bits","8":"no_depth","16":"divide_twice"},{"40":"mono_only","640":"audio_bits"},{"160":"mono_only","2560":"audio_bits","20":"no_depth","40":"divide_twice"},{"80":"mono_only","1280":"audio_bits"},{"60":"mono_only","960":"audio_bits"},{"24":"mono_only","384":"audio_bits"},{"100":"mono_only","1600":"audio_bits"},{"120":"mono_only","1920":"audio_bits"},{"240":"mono_only","3840":"audio_bits","30":"no_depth","60":"divide_twice"}],[{"56":"duration_bits","7000":"duration_khz"},{"2":"duration_stereo","32":"duration_bits","4000":"duration_khz"},{"4":"duration_stereo","1":"duration_bytes","64":"duration_bits","8000":"duration_khz"},{"24":"duration_bits","3000":"duration_khz"},{"1":"duration_stereo","16":"duration_bits","2000":"duration_khz"},{"40":"duration_bits","5000":"duration_khz"},{"4":"duration_stereo","1":"duration_bytes","64":"duration_bits","8000":"duration_khz"},{"2":"duration_stereo","32":"duration_bits","4000":"duration_khz"},{"56":"duration_bits","7000":"duration_khz"},{"2":"duration_stereo","32":"duration_bits","4000":"duration_khz"},{"1":"duration_stereo","16":"duration_bits","2000":"duration_khz"},{"3":"duration_stereo","48":"duration_bits","6000":"duration_khz"},{"2":"duration_stereo","32":"duration_bits","4000":"duration_khz"},{"4":"duration_stereo","1":"duration_bytes","64":"duration_bits","8000":"duration_khz"},{"24":"duration_bits","3000":"duration_khz"},{"40":"duration_bits","5000":"duration_khz"}],[{"8":"run_count","22":"raw_pixels","44":"separate_pixels","4":"colours_only"},{"7":"run_count","17":"raw_pixels","34":"separate_pixels","4":"colours_only"},{"3":"run_count","8":"raw_pixels","16":"separate_pixels","4":"colours_only"},{"10":"raw_pixels","20":"separate_pixels"},{"3":"run_count","7":"raw_pixels","14":"separate_pixels","4":"colours_only"},{"3":"run_count","10":"raw_pixels","20":"separate_pixels","4":"colours_only"},{"5":"run_count","20":"separate_pixels","4":"colours_only"},{"6":"raw_pixels","12":"separate_pixels"},{"6":"run_count","15":"raw_pixels","30":"separate_pixels","4":"colours_only"},{"3":"run_count","12":"separate_pixels","4":"colours_only"},{"10":"raw_pixels","20":"separate_pixels"},{"3":"run_count","5":"raw_pixels","10":"separate_pixels","4":"colours_only"},{"8":"run_count","21":"raw_pixels","42":"separate_pixels","4":"colours_only"},{"7":"run_count","19":"raw_pixels","38":"separate_pixels","4":"colours_only"},{"6":"run_count","15":"raw_pixels","30":"separate_pixels","4":"colours_only"},{"8":"run_count","17":"raw_pixels","34":"separate_pixels","4":"colours_only"}],[{"4":"run_remainder","74":"run_pixel"},{"3":"run_remainder","59":"run_pixel"},{"6":"run_extra","75":"run_pixel"},{"4":"run_remainder","70":"run_pixel"},{"5":"run_remainder","80":"run_pixel"},{"6":"run_remainder","92":"run_pixel"},{"5":"run_remainder","85":"run_pixel"},{"5":"run_extra","60":"run_pixel"},{"3":"run_remainder","55":"run_pixel"},{"6":"run_remainder","95":"run_pixel"},{"3":"run_remainder","47":"run_pixel"},{"3":"run_remainder","50":"run_pixel"},{"7":"run_extra","90":"run_pixel"},{"6":"run_remainder","104":"run_pixel"},{"1":"run_remainder","16":"run_pixel"},{"5":"run_remainder","77":"run_pixel"}],[{"49":"dict_omitted","41":"dict_no_code","16":"compressed_total","56":"word_total"},{"9":"dict_omitted","5":"dict_no_code","8":"compressed_total","12":"word_total"},{"20":"dict_omitted","14":"dict_no_code","11":"compressed_total","24":"word_total"},{"28":"dict_omitted","20":"dict_no_code","13":"compressed_total","32":"word_total"},{"64":"dict_omitted","55":"dict_no_code","18":"compressed_total","72":"word_total"},{"24":"dict_omitted","19":"dict_no_code","12":"compressed_total","30":"word_total"},{"48":"dict_omitted","39":"dict_no_code","16":"compressed_total","54":"word_total"},{"40":"dict_omitted","34":"dict_no_code","15":"compressed_total","48":"word_total"},{"12":"dict_omitted","7":"dict_no_code","9":"compressed_total","15":"word_total"},{"42":"dict_omitted","34":"dict_no_code","15":"compressed_total","48":"word_total"},{"56":"dict_omitted","47":"dict_no_code","17":"compressed_total","63":"word_total"},{"30":"dict_omitted","24":"dict_no_code","13":"compressed_total","36":"word_total"},{"24":"dict_omitted","15":"dict_no_code","13":"compressed_total","27":"word_total"},{"15":"dict_omitted","11":"dict_no_code","20":"word_total"},{"28":"dict_omitted","23":"dict_no_code","13":"compressed_total","35":"word_total"},{"20":"dict_omitted","15":"dict_no_code","11":"compressed_total","25":"word_total"}],[{"20":"remaining_percent","48":"saved_bytes","400":"changed_base"},{"10":"remaining_percent","72":"saved_bytes","900":"changed_base"},{"75":"remaining_percent","10":"saved_bytes"},{"20":"remaining_percent","160":"saved_bytes","400":"changed_base"},{"90":"remaining_percent","8":"saved_bytes"},{"25":"remaining_percent","15":"saved_bytes","300":"changed_base"},{"40":"remaining_percent","48":"saved_bytes","150":"changed_base"},{"60":"remaining_percent","16":"saved_bytes"},{"40":"remaining_percent","24":"saved_bytes","150":"changed_base"},{"10":"remaining_percent","18":"saved_bytes","900":"changed_base"},{"30":"remaining_percent","56":"saved_bytes"},{"20":"remaining_percent","64":"saved_bytes","400":"changed_base"},{"30":"remaining_percent","28":"saved_bytes"},{"70":"remaining_percent","18":"saved_bytes"},{"40":"remaining_percent","36":"saved_bytes","150":"changed_base"},{"80":"remaining_percent","4":"saved_bytes","25":"changed_base"}]],"guides":{"all_triple":{"title":"Length of ASCII characters","tip":"This total matches three bytes per character. Check the stated length of each ASCII letter.","prompt":"How should you start when UTF-8 characters use different numbers of bytes?","options":["Use the character count as bytes","Group characters by byte length"],"key":1,"why":"Multiply each group size by its stated bytes per character, then add the results."},"ascii_before":{"title":"Count from zero","tip":"Label the offsets from the starting letter. Its own offset is zero.","prompt":"Do uppercase M and lowercase m have the same ASCII code?","options":["No","Yes"],"key":0,"why":"Each case has its own sequence of consecutive codes. The first letter has offset zero."},"ascii_lower":{"title":"Check the target letter","tip":"This code represents a lowercase letter. Check the case of the target letter.","prompt":"Do uppercase M and lowercase m have the same ASCII code?","options":["No","Yes"],"key":0,"why":"Each case has its own sequence of consecutive codes. The first letter has offset zero."},"ascii_offset":{"title":"Offset and character code","tip":"This matches the offset alone. Include the starting character's code.","prompt":"Uppercase ASCII codes increase by one in alphabetical order. How many steps take D to F?","options":["Three","Two"],"key":1,"why":"D to E takes one step and E to F takes another. Add the steps to the starting code before converting to binary."},"ascii_start":{"title":"Count to the target letter","tip":"This represents the given letter. Count the steps to the target.","prompt":"Uppercase ASCII codes increase by one in alphabetical order. How many steps take D to F?","options":["Three","Two"],"key":1,"why":"D to E takes one step and E to F takes another. Add the steps to the starting code before converting to binary."},"ascii_upper":{"title":"Check letter case","tip":"Check the word “lowercase”. Uppercase and lowercase letters have different ASCII codes.","prompt":"Do uppercase M and lowercase m have the same ASCII code?","options":["No","Yes"],"key":0,"why":"Each case has its own sequence of consecutive codes. The first letter has offset zero."},"audio_bits":{"title":"Total bits and bytes","tip":"This matches the total bits for the recording. Check the final unit.","prompt":"How do you convert 24 bits to bytes?","options":["Divide by 8","Multiply by 8"],"key":0,"why":"Each byte contains eight bits. Label the starting and target units before choosing the operation."},"bcd_for_binary":{"title":"Whole number or individual digits?","tip":"This matches encoding each denary digit separately. Check which representation the question requires.","prompt":"Which values get separate four-bit groups when encoding denary 37 in 8421 BCD?","options":["3 and 7","32 and 5"],"key":0,"why":"In 8421 BCD, each decimal digit gets four bits. Ordinary binary uses place values for the whole number."},"binary_total":{"title":"Include the smaller amount","tip":"This matches the larger byte total. Compare it with the smaller total.","prompt":"To find how many more bytes one file uses than another, which quantity do you need?","options":["The difference","The sum"],"key":0,"why":"Convert each full amount to bytes. Subtract the smaller byte total from the larger one."},"bitmap_bits":{"title":"Pixel data and header","tip":"This matches the total pixel bits. Check the units, then include the header.","prompt":"How do you convert 24 bits to bytes?","options":["Divide by 8","Multiply by 8"],"key":0,"why":"Each byte contains eight bits. Label the starting and target units before choosing the operation."},"bits_for_levels":{"title":"Bits and levels","tip":"This matches the bits per sample. Count the codes those bits can represent.","prompt":"How many two-bit binary patterns are there from 00 to 11?","options":["Four","Three"],"key":0,"why":"Include zero. Each extra bit doubles the number of possible values."},"both_channels":{"title":"How many channels?","tip":"This matches the sample count for both channels together. Check which channel the question asks for.","prompt":"A recording has 2 channels, left and right. For the left channel's sample count, do you include the right channel?","options":["Yes","No"],"key":1,"why":"The given rate applies to each channel separately. Multiply one channel's rate by the duration."},"byte_each":{"title":"Where does padding go?","tip":"This total matches one byte per character. Pack the codes without gaps and pad only the last byte.","prompt":"When packing 17 data bits into whole bytes, how can you keep all 17 bits?","options":["Pad the final byte","Discard the remaining bit"],"key":0,"why":"Each byte holds eight bits. Keep the leftover bits in another byte and fill the unused positions at the end."},"changed_base":{"title":"Check the denominator","tip":"Express the bytes saved as a fraction of the original file size, then multiply by 100.","prompt":"To find the percentage saved by compression, what do you divide the bytes saved by?","options":["Original size","Compressed size"],"key":0,"why":"Divide the difference between the original and new sizes by the original size. Multiply by 100."},"colour_count":{"title":"Colour count and bit depth","tip":"Check whether you need the number of colours or the bits needed for each colour.","prompt":"Three bits per pixel allow eight colours. Does a fixed code for nine colours need another bit?","options":["No","Yes"],"key":1,"why":"Choose the smallest bit count that gives enough codes. An exact fit is sufficient."},"colours_only":{"title":"Colours and runs","tip":"When a colour occurs again, check for a different colour in between.","prompt":"In run-length encoding, can the first and last B in BWWB share a run?","options":["Yes","No"],"key":1,"why":"Run-length encoding merges only consecutive identical symbols. Store the length and colour of each run."},"compressed_total":{"title":"Compressed size and saving","tip":"This matches the total compressed size. Check which quantity the question asks for.","prompt":"A compressed file stores its own dictionary and replaces each word with a code. What counts towards file size?","options":["Replacement codes only","Dictionary and all replacement codes"],"key":1,"why":"Store the word and its code in the dictionary, plus one code for each occurrence. Subtract all these bytes from the original size."},"count_chars":{"title":"Characters and bytes","tip":"This matches the character count. Check how many bytes each character type uses.","prompt":"How should you start when UTF-8 characters use different numbers of bytes?","options":["Use the character count as bytes","Group characters by byte length"],"key":1,"why":"Multiply each group size by its stated bytes per character, then add the results."},"decimal_total":{"title":"Compare both quantities","tip":"This matches the decimal byte total. Write both totals before subtracting.","prompt":"To find how many more bytes one file uses than another, which quantity do you need?","options":["The difference","The sum"],"key":0,"why":"Convert each full amount to bytes. Subtract the smaller byte total from the larger one."},"depth_bytes":{"title":"Units per pixel","tip":"This matches bytes per pixel. Check the requested unit.","prompt":"After removing the header, what does multiplying the pixel data size in bytes by 8 give?","options":["Total pixel count","Total bits of pixel data"],"key":1,"why":"Remove the header. Multiply the remaining bytes by eight, then divide by the pixel count (width × height) to find bits per pixel."},"depth_extra":{"title":"Minimum colour depth","tip":"Try one fewer bit and count the available codes. An exact fit covers every colour.","prompt":"Three bits per pixel allow eight colours. Does a fixed code for nine colours need another bit?","options":["No","Yes"],"key":1,"why":"Choose the smallest bit count that gives enough codes. An exact fit is sufficient."},"depth_floor":{"title":"Check the number of codes","tip":"How many colours does your bit depth allow? Check whether this covers them all.","prompt":"Three bits per pixel allow eight colours. Does a fixed code for nine colours need another bit?","options":["No","Yes"],"key":1,"why":"Choose the smallest bit count that gives enough codes. An exact fit is sufficient."},"depth_size":{"title":"File size and colour depth","tip":"This matches the total bytes of pixel data. Find the bits for one pixel.","prompt":"After removing the header, what does multiplying the pixel data size in bytes by 8 give?","options":["Total pixel count","Total bits of pixel data"],"key":1,"why":"Remove the header. Multiply the remaining bytes by eight, then divide by the pixel count (width × height) to find bits per pixel."},"depth_total":{"title":"From the image to one pixel","tip":"This matches the total pixel bits. Use the image width and height to find the pixel count.","prompt":"After removing the header, what does multiplying the pixel data size in bytes by 8 give?","options":["Total pixel count","Total bits of pixel data"],"key":1,"why":"Remove the header. Multiply the remaining bytes by eight, then divide by the pixel count (width × height) to find bits per pixel."},"dict_no_code":{"title":"Check the dictionary entry","tip":"Check that the dictionary stores both the original word and its code.","prompt":"A compressed file stores its own dictionary and replaces each word with a code. What counts towards file size?","options":["Replacement codes only","Dictionary and all replacement codes"],"key":1,"why":"Store the word and its code in the dictionary, plus one code for each occurrence. Subtract all these bytes from the original size."},"dict_omitted":{"title":"Include dictionary storage","tip":"This matches the saving before storing the dictionary. Subtract the size of one dictionary entry from that saving.","prompt":"A compressed file stores its own dictionary and replaces each word with a code. What counts towards file size?","options":["Replacement codes only","Dictionary and all replacement codes"],"key":1,"why":"Store the word and its code in the dictionary, plus one code for each occurrence. Subtract all these bytes from the original size."},"divide_twice":{"title":"Count your conversions","tip":"Label each step. Once a quantity is in bytes, there is no need to divide by eight again.","prompt":"How do you convert 24 bits to bytes?","options":["Divide by 8","Multiply by 8"],"key":0,"why":"Each byte contains eight bits. Label the starting and target units before choosing the operation."},"double_chars":{"title":"Variable-length codes","tip":"This total matches two bytes per character. Use the different lengths given for the two groups.","prompt":"How should you start when UTF-8 characters use different numbers of bytes?","options":["Use the character count as bytes","Group characters by byte length"],"key":1,"why":"Multiply each group size by its stated bytes per character, then add the results."},"drop_sign":{"title":"Include the first bit","tip":"This matches the sum of the low seven bits. Check the weight of the first bit.","prompt":"What is the weight of the most significant bit in four-bit two's complement?","options":["+8","−8"],"key":1,"why":"The most significant bit has a negative weight. Add the positive contributions of the remaining bits."},"duration_bits":{"title":"Convert before dividing","tip":"Label the total size and rate to avoid converting between bits and bytes twice.","prompt":"Which rate lets you divide a size in bytes directly to find the duration?","options":["Bytes per second","Bits per second"],"key":0,"why":"Dividing total bytes by bytes per second gives seconds. You can also convert both quantities to bits."},"duration_bytes":{"title":"Match the units","tip":"Check whether the size is in bytes or bits. Use the same unit for the amount recorded each second.","prompt":"Which rate lets you divide a size in bytes directly to find the duration?","options":["Bytes per second","Bits per second"],"key":0,"why":"Dividing total bytes by bytes per second gives seconds. You can also convert both quantities to bits."},"duration_khz":{"title":"Convert the rate","tip":"Check the time unit. Dividing the sample count by the rate in kHz gives milliseconds.","prompt":"How do you convert 3 kHz to Hz?","options":["Multiply by 1000","Divide by 1000"],"key":0,"why":"The k means one thousand. Express the rate in samples per second before multiplying by seconds."},"duration_stereo":{"title":"Channels and duration","tip":"This matches the duration for two channels at the given rate. Use the stated channel count to find bytes per second.","prompt":"Which rate lets you divide a size in bytes directly to find the duration?","options":["Bytes per second","Bits per second"],"key":0,"why":"Dividing total bytes by bytes per second gives seconds. You can also convert both quantities to bits."},"extra_one":{"title":"When to stop in one's complement","tip":"This pattern matches two's complement. Check which representation is requested.","prompt":"A byte stores +5 as 00000101. How do you change it to −5 in one's complement?","options":["Change only the first bit","Invert every bit"],"key":1,"why":"Invert every bit, including leading zeros. For two's complement, add 1 afterwards."},"header_as_bits":{"title":"Units of the header","tip":"The header size is already in bytes. Divide only the pixel bit count by eight.","prompt":"How often should you count the file header for several objects in one file?","options":["Once per file","Once per object"],"key":0,"why":"Find the total object or pixel data first. Convert to the same units and add the header once."},"highest_code":{"title":"Include zero","tip":"This matches the highest unsigned code. Count all the possible quantisation levels.","prompt":"How many two-bit binary patterns are there from 00 to 11?","options":["Four","Three"],"key":0,"why":"Include zero. Each extra bit doubles the number of possible values."},"missing_one":{"title":"After inverting","tip":"This pattern matches one's complement. Check whether there is one more step.","prompt":"To encode −5 in two's complement, you invert all eight bits of +5. What comes next?","options":["Add 1","Stop"],"key":0,"why":"Inverting gives one's complement. Add 1 to get two's complement. Keep the specified bit width throughout."},"mono_only":{"title":"Count the channels","tip":"This matches the data for 1 channel. Check how many channels the recording stores.","prompt":"A recording has 2 channels. How do you find the total amount of raw audio data?","options":["Use only the left channel","Add both channels"],"key":1,"why":"The rate is per channel. Each channel stores its own samples, so include both sets."},"no_depth":{"title":"Bits per sample","tip":"Multiply the total samples by the bits per sample before converting the bits to bytes.","prompt":"What do you multiply the total sample count by to obtain the total bits?","options":["Sample rate again","Bits per sample"],"key":1,"why":"Multiply the sample count by the bits per sample. Divide by eight if the answer must be in bytes."},"omit_fill":{"title":"Include every property","tip":"Check the fill colour storage in each circle record.","prompt":"Each circle stores its centre, radius and fill colour. What must you count for each circle?","options":["Coordinates only","All properties"],"key":1,"why":"List the bytes for coordinates, radius and fill colour for one circle. Multiply the total by the number of circles."},"omit_header":{"title":"Include the file header","tip":"This matches the data size alone. Check whether the question gives a header.","prompt":"How often should you count the file header for several objects in one file?","options":["Once per file","Once per object"],"key":0,"why":"Find the total object or pixel data first. Convert to the same units and add the header once."},"one_block":{"title":"Check the quantity","tip":"This matches the difference for one unit. Check how many units are given on each side.","prompt":"To find how many more bytes one file uses than another, which quantity do you need?","options":["The difference","The sum"],"key":0,"why":"Convert each full amount to bytes. Subtract the smaller byte total from the larger one."},"one_record":{"title":"From one circle to the file","tip":"This matches the properties of one circle. Include the object count and the header.","prompt":"Each circle stores its centre, radius and fill colour. What must you count for each circle?","options":["Coordinates only","All properties"],"key":1,"why":"List the bytes for coordinates, radius and fill colour for one circle. Multiply the total by the number of circles."},"ones_positive":{"title":"Check the sign","tip":"These bits represent the positive value. Check the minus sign in the question.","prompt":"A byte stores +5 as 00000101. How do you change it to −5 in one's complement?","options":["Change only the first bit","Invert every bit"],"key":1,"why":"Invert every bit, including leading zeros. For two's complement, add 1 afterwards."},"ones_sign":{"title":"Which bits change?","tip":"This pattern differs from the positive value only in the leading bit. Check the one's complement rule.","prompt":"A byte stores +5 as 00000101. How do you change it to −5 in one's complement?","options":["Change only the first bit","Invert every bit"],"key":1,"why":"Invert every bit, including leading zeros. For two's complement, add 1 afterwards."},"only_ascii":{"title":"Include both groups","tip":"This matches the bytes for the ASCII letters alone. Include the Chinese characters too.","prompt":"How should you start when UTF-8 characters use different numbers of bytes?","options":["Use the character count as bytes","Group characters by byte length"],"key":1,"why":"Multiply each group size by its stated bytes per character, then add the results."},"only_han":{"title":"Include both groups","tip":"This matches the bytes for the Chinese characters alone. Include the ASCII letters too.","prompt":"How should you start when UTF-8 characters use different numbers of bytes?","options":["Use the character count as bytes","Group characters by byte length"],"key":1,"why":"Multiply each group size by its stated bytes per character, then add the results."},"pack_bits":{"title":"From bits to whole bytes","tip":"This matches the total bits before packing. Check the units and any partial final byte.","prompt":"How do you convert 24 bits to bytes?","options":["Divide by 8","Multiply by 8"],"key":0,"why":"Each byte contains eight bits. Label the starting and target units before choosing the operation."},"pack_floor":{"title":"Count leftover bits","tip":"This matches the number of completely filled bytes. Check whether any bits remain at the end.","prompt":"When packing 17 data bits into whole bytes, how can you keep all 17 bits?","options":["Pad the final byte","Discard the remaining bit"],"key":0,"why":"Each byte holds eight bits. Keep the leftover bits in another byte and fill the unused positions at the end."},"pixels_bits":{"title":"Use matching units","tip":"Check whether your pixel data is still in bits. The header is already in bytes.","prompt":"How do you convert 24 bits to bytes?","options":["Divide by 8","Multiply by 8"],"key":0,"why":"Each byte contains eight bits. Label the starting and target units before choosing the operation."},"positive_bits":{"title":"Check the sign","tip":"These bits match the positive value. Check the number you need to represent.","prompt":"To encode −5 in two's complement, you invert all eight bits of +5. What comes next?","options":["Add 1","Stop"],"key":0,"why":"Inverting gives one's complement. Add 1 to get two's complement. Keep the specified bit width throughout."},"raw_pixels":{"title":"Original and encoded length","tip":"This matches the original pixel count. Which consecutive pixels can you combine?","prompt":"In run-length encoding, can the first and last B in BWWB share a run?","options":["Yes","No"],"key":1,"why":"Run-length encoding merges only consecutive identical symbols. Store the length and colour of each run."},"remaining_percent":{"title":"Remaining and saved percentages","tip":"This matches the percentage remaining. Check what “saved” means here.","prompt":"To find the percentage saved by compression, what do you divide the bytes saved by?","options":["Original size","Compressed size"],"key":0,"why":"Divide the difference between the original and new sizes by the original size. Multiply by 100."},"repeat_header":{"title":"Count the header once","tip":"The header belongs to the file. Multiply only the size of one circle record by the number of circles.","prompt":"How often should you count the file header for several objects in one file?","options":["Once per file","Once per object"],"key":0,"why":"Find the total object or pixel data first. Convert to the same units and add the header once."},"reverse_byte":{"title":"Check bit order","tip":"The units bit belongs on the right. If you divide repeatedly by two, write each new remainder to the left.","prompt":"When converting denary to binary by repeated division by two, where does the first remainder go?","options":["Left end","Right end"],"key":1,"why":"The first remainder gives the units bit. Write subsequent remainders to its left."},"reversed_hex":{"title":"Read the bits in order","tip":"Group every four bits from left to right, keeping the original order.","prompt":"Split a byte into two groups of four bits. Where does the left group go in the hex answer?","options":["Left","Right"],"key":0,"why":"Each four-bit group gives one hexadecimal digit. Keep the groups in order and use weights 8, 4, 2 and 1 in each."},"run_count":{"title":"Runs and bytes","tip":"This matches the number of runs. What information must each run store?","prompt":"In run-length encoding, can the first and last B in BWWB share a run?","options":["Yes","No"],"key":1,"why":"Run-length encoding merges only consecutive identical symbols. Store the length and colour of each run."},"run_extra":{"title":"Check an exact fit","tip":"Group by the maximum run length. Check whether any pixels remain.","prompt":"A run holds at most ten pixels. What is the minimum number of runs for twenty identical pixels?","options":["Two","Three"],"key":0,"why":"Use the longest possible runs. Add a run only if pixels remain."},"run_pixel":{"title":"Pixels and runs","tip":"Group adjacent matching pixels into runs up to the stated maximum length.","prompt":"A run holds at most ten pixels. What is the minimum number of runs for twenty identical pixels?","options":["Two","Three"],"key":0,"why":"Use the longest possible runs. Add a run only if pixels remain."},"run_remainder":{"title":"Is there a partial run?","tip":"Check whether pixels left after integer division still need storage.","prompt":"A run holds at most ten pixels. What is the minimum number of runs for twenty identical pixels?","options":["Two","Three"],"key":0,"why":"Use the longest possible runs. Add a run only if pixels remain."},"same_prefix":{"title":"Binary and decimal prefixes","tip":"The i marks a binary prefix. Compare the byte counts for one unit of each kind.","prompt":"Which unit contains 1,024 bytes?","options":["kB","KiB"],"key":1,"why":"One KiB is 1,024 bytes and one kB is 1,000 bytes. For MiB and MB, apply the corresponding factor twice."},"sample_scale":{"title":"Milliseconds and seconds","tip":"A rate in samples per second needs a duration in seconds. Divide milliseconds by 1,000 to get seconds.","prompt":"To multiply a rate in samples per second by a duration directly, which unit should the duration use?","options":["Seconds","Milliseconds"],"key":0,"why":"Use seconds with samples per second. A rate of 1 kHz also means one sample per millisecond, so kHz works directly with ms."},"saturate_sum":{"title":"Outside the range","tip":"This value is the largest positive result that fits. The adder keeps the rightmost 8 bits of the actual sum.","prompt":"A four-bit two's complement adder stores 1000 after adding +7 and +1. What did it keep?","options":["Low-order bits","Maximum possible value"],"key":0,"why":"Read the rightmost bits at the stated width. For example, in four-bit two's complement, 1000 represents −8 and 0111 is the maximum, +7."},"saved_bytes":{"title":"Bytes and percentages","tip":"This matches the bytes saved. Check the required unit.","prompt":"To find the percentage saved by compression, what do you divide the bytes saved by?","options":["Original size","Compressed size"],"key":0,"why":"Divide the difference between the original and new sizes by the original size. Multiply by 100."},"separate_pixels":{"title":"Find adjacent matches","tip":"This size matches one run per pixel. Combine adjacent pixels of the same colour.","prompt":"In run-length encoding, can the first and last B in BWWB share a run?","options":["Yes","No"],"key":1,"why":"Run-length encoding merges only consecutive identical symbols. Store the length and colour of each run."},"sign_magnitude":{"title":"What does the sign bit mean?","tip":"This matches sign and magnitude. Check the required representation.","prompt":"To encode −5 in two's complement, you invert all eight bits of +5. What comes next?","options":["Add 1","Stop"],"key":0,"why":"Inverting gives one's complement. Add 1 to get two's complement. Keep the specified bit width throughout."},"sign_only":{"title":"Reading a negative number","tip":"This value matches a sign-and-magnitude reading. In two's complement, the leading bit has a negative weight.","prompt":"What is the weight of the most significant bit in four-bit two's complement?","options":["+8","−8"],"key":1,"why":"The most significant bit has a negative weight. Add the positive contributions of the remaining bits."},"swapped_bcd":{"title":"Align tens and units","tip":"Find the four bits for the tens digit. Give the units digit a full group too.","prompt":"Which values get separate four-bit groups when encoding denary 37 in 8421 BCD?","options":["3 and 7","32 and 5"],"key":0,"why":"In 8421 BCD, each decimal digit gets four bits. Ordinary binary uses place values for the whole number."},"swapped_nibbles":{"title":"Keep the groups in order","tip":"The first four bits give the left hex digit. Keep that digit even when it is zero.","prompt":"Split a byte into two groups of four bits. Where does the left group go in the hex answer?","options":["Left","Right"],"key":0,"why":"Each four-bit group gives one hexadecimal digit. Keep the groups in order and use weights 8, 4, 2 and 1 in each."},"unsigned_register":{"title":"Weight of the leading bit","tip":"This matches the unsigned value. Label each bit with its two's complement weight.","prompt":"What is the weight of the most significant bit in four-bit two's complement?","options":["+8","−8"],"key":1,"why":"The most significant bit has a negative weight. Add the positive contributions of the remaining bits."},"unsigned_sum":{"title":"Sum and stored value","tip":"This matches the mathematical sum. Read the stored bits at the stated width.","prompt":"A four-bit two's complement adder stores 1000 after adding +7 and +1. What did it keep?","options":["Low-order bits","Maximum possible value"],"key":0,"why":"Read the rightmost bits at the stated width. For example, in four-bit two's complement, 1000 represents −8 and 0111 is the maximum, +7."},"whole_bcd":{"title":"One BCD group per digit","tip":"This matches the whole number in ordinary binary. Check the BCD requirement.","prompt":"Which values get separate four-bit groups when encoding denary 37 in 8421 BCD?","options":["3 and 7","32 and 5"],"key":0,"why":"In 8421 BCD, each decimal digit gets four bits. Ordinary binary uses place values for the whole number."},"word_total":{"title":"Find the net saving","tip":"This matches the original size. Include the space used after compression.","prompt":"A compressed file stores its own dictionary and replaces each word with a code. What counts towards file size?","options":["Replacement codes only","Dictionary and all replacement codes"],"key":1,"why":"Store the word and its code in the dictionary, plus one code for each occurrence. Subtract all these bytes from the original size."}}});
