'use strict';

// Chapters share the old four-slot skill numbering. Each network topic
// leaves its fourth position unused. Card IDs use a separate base of ten.
window.GuestNetworks=((topics)=>{
  const titles=['Information representation','Communication'];
  const sketches=[
    'M12 4h8v7h-8zM4 21h8v7H4zM20 21h8v7h-8zM16 11v5M8 21v-5h16v5',
    'M4 5h24v8H4zM4 19h24v8H4zM8 9h1M8 23h1M20 9h4M20 23h4',
    'M12 12h8v8h-8zM4 4h5v5H4zM23 4h5v5h-5zM4 23h5v5H4zM23 23h5v5h-5zM9 9l3 3M23 9l-3 3M23 23l-3-3M9 23l3-3',
    'M5 15h22v11H5zM9 15V7M23 15V7M10 21h1M15 21h1M20 21h2',
    'M4 12q12-11 24 0M8 17q8-8 16 0M12 22q4-4 8 0M15 26h2',
    'M3 10h8l-3-3M11 10l-3 3M29 22h-8l3-3M21 22l3 3M18 5l-6 12h8l-6 10',
    'M4 6h24v20H4zM4 12h24M8 9h1M13 9h1M8 19h3M15 19h3M22 19h2',
    'M9 25a6 6 0 1 1 0-12 8 8 0 0 1 15 2 5 5 0 0 1 0 10z',
    'M16 3a13 13 0 1 0 0 26 13 13 0 1 0 0-26M16 3q-12 13 0 26M16 3q12 13 0 26M4 16h24'
  ];
  // Link cards to skills only when they practise the same distinction.
  const transfer=[
    [0,0,0,0],[1,0,2,2],[0,1,2,1],[0,1,2,0],[0,0,2,2],
    [0,1,2,1],[0,1,2,2],[0,1,1,2],[0,1,1,1]
  ];
  const links=new Map();
  transfer.forEach((row,i)=>row.forEach((skill,j)=>links.set(60+10*i+j,24+4*i+skill)));
  const skills=topics.flatMap((t,i)=>t.skills.map((_,j)=>24+4*i+j));
  const inChapter=(state,i)=>(state.chapter===2)===(i>=6);

  function cycle(state,day,extra){
    if(extra)return skills.map((_,i)=>skills[(day*5+i*7)%skills.length]);
    // New students encounter local networks before subnetting. Return to
    // weak skills on the due dates assigned by the shared review queue.
    const tries=id=>state.tries?.[id]||0;
    return skills.slice().sort((a,b)=>tries(a)-tries(b)||a-b);
  }
  function heading(host,state,{add,button,count,choose,lineIcon}){
    const current=state.chapter===2?2:1;
    const line=add(host,'div','course-line');
    add(line,'span','eyebrow','9618 Computer Science');
    const change=button(line,'chapter-select','Chapter '+current,open);
    change.setAttribute('aria-haspopup','dialog');
    change.setAttribute('aria-label','Choose chapter, currently Chapter '+current);
    add(host,'h1','',titles[current-1]);
    function open(){
      const dlg=add(document.body,'dialog','chapter-dialog');
      const top=add(dlg,'div','chapter-header');
      const title=add(top,'h2','','Choose chapter');
      title.id='chapter-heading';
      dlg.setAttribute('aria-labelledby',title.id);
      button(top,'exit','Cancel',()=>dlg.close());
      const completed=[0,0];
      for(let i=0;i<15;i++)completed[Number(i>=6)]+=count('passed',i);
      titles.forEach((name,index)=>{
        const n=index+1;
        const b=button(dlg,'chapter-row','',()=>{
          dlg.close();
          if(current!==n)choose(n);
        });
        b.dataset.chapter=n;
        const copy=add(b,'span','');
        add(copy,'small','','Chapter '+n);
        add(copy,'strong','',name);
        add(copy,'span','chapter-score',completed[index]+' / '+[24,27][index]+' skills passed');
        if(n===current){
          b.setAttribute('aria-current','true');b.autofocus=true;
          lineIcon(add(b,'span','chapter-tick'),'check');
        }
      });
      add(dlg,'p','','Daily goals are shared. A round you’ve started stays in its original chapter.');
      dlg.onclose=()=>dlg.remove();
      dlg.showModal();
    }
  }
  function choices(form,item,add){
    form.classList.add('network-form');
    const set=add(form,'fieldset','network-options');
    add(set,'legend','network-legend','Choose one answer');
    item.options.forEach((text,i)=>{
      const label=add(set,'label','network-choice');
      const input=add(label,'input');
      input.type='radio';input.name='network';input.value=String(i);
      const tag=add(label,'span','network-letter','ABC'[i]);
      tag.setAttribute('aria-hidden','true');
      add(label,'span','network-text',text);
    });
    return set;
  }
  function read(form,item){
    const selected=form.querySelector('input[name="network"]:checked');
    if(!selected||!item.options[selected.value])throw Error('Choose one answer.');
    return item.options[selected.value];
  }
  function explain(host,item,answer,right,used,{add,terms}){
    host.classList.add('network-feedback');
    if(right)add(host,'strong','',used?'Correct with a hint':'Correct');
    else{
      if(answer!==undefined){
        add(host,'small','','Your answer');
        add(host,'p','network-miss',answer);
      }
      add(host,'small','','Correct answer');
      add(host,'strong','network-answer',item.answer);
    }
    terms(add(host,'p','network-why'),item.explanation);
  }
  return Object.freeze({topics,sketches,links,skills,inChapter,cycle,heading,choices,read,explain});
})([{"name":"LANs and WANs","skills":[{"name":"Network reach","items":[{"prompt":"One arena runs its own Wi-Fi for 2,000 ticket scanners. Why can this still be a LAN?","format":"choice","options":["Each scanner has a wireless network card.","The scanners share a network within one site.","The scanners all use the same application."],"key":1,"answer":"The scanners share a network within one site.","unit":"","hint":"Imagine replacing every scanner with a desk PC. What stays the same?","explanation":"The network covers one arena under one operator. A wireless LAN can serve many devices. The application and the choice of radio do not determine its reach."},{"prompt":"A cinema chain links the LANs of two cinemas 500 km apart. Both belong to one company. How should the link be described?","format":"choice","options":["A LAN link because both ends have the same owner","A LAN link because only two sites are connected","A WAN link joining geographically distant sites"],"key":2,"answer":"A WAN link joining geographically distant sites","unit":"","hint":"Look at the distance between the sites, then consider what the link joins.","explanation":"Each cinema can run its own LAN. The connection across the region joins those LANs into a WAN, even when one company owns them both."},{"prompt":"The school has a LAN in each of two cities. Which file transfer needs a WAN?","format":"choice","options":["From a lab PC to the printer beside it on the same LAN","Between two library PCs on the same LAN","From one campus to the other"],"key":2,"answer":"From one campus to the other","unit":"","hint":"Trace where each journey starts and ends.","explanation":"The two campuses have separate local networks. A link across cities joins them over a wide area."},{"prompt":"A pupil on the school LAN opens a website hosted overseas. How does this affect the network inside the school?","format":"choice","options":["It remains a LAN.","It becomes part of the website’s local network.","It becomes a WAN until the browser closes."],"key":0,"answer":"It remains a LAN.","unit":"","hint":"Has anything changed about the area covered by the school’s own equipment?","explanation":"The school LAN covers the same site. Accessing a distant server uses other networks beyond it."}]},{"name":"Shared resources","items":[{"prompt":"A school loses its only Internet connection. Its LAN still works. Which task can a PC finish using just that LAN?","format":"choice","options":["Send a saved file to a pupil working from home","Upload a saved file to a public cloud drive","Print a saved file on the lab’s network printer"],"key":2,"answer":"Print a saved file on the lab’s network printer","unit":"","hint":"Trace the path to each destination. Which path stays inside the school?","explanation":"The print job travels from the PC to the printer over the working LAN. The cloud drive and the pupil at home both require a working external link."},{"prompt":"Three desks edit the same seating plan. Separate copies often disagree. Which use of their LAN tackles this problem directly?","format":"choice","options":["Send each desk a separate attachment after lunch","Open one shared plan on the local file server","Copy the plan to each desk at the start of the day"],"key":1,"answer":"Open one shared plan on the local file server","unit":"","hint":"What happens to the next edit a minute after the copies are distributed?","explanation":"A shared file gives each desk the same current version when it opens the plan. Independent copies can diverge as soon as one desk saves an edit."},{"prompt":"Six art PCs share one network printer. Two pupils send posters while it is busy. What can a shared print queue do?","format":"choice","options":["Hold the jobs until the printer is free","Give each PC a separate physical printer","Make the printer produce two posters at once"],"key":0,"answer":"Hold the jobs until the printer is free","unit":"","hint":"Think about what can be stored while the hardware is busy.","explanation":"The queue holds waiting jobs and sends them to the same printer in turn. Sharing does not add printing hardware."},{"prompt":"A club stores its magazine in a shared folder on the school LAN. Members should read it but only editors may change it. What helps?","format":"choice","options":["Give every member write access to the folder","Set different folder permissions for each group","Let only editors connect to the school LAN"],"key":1,"answer":"Set different folder permissions for each group","unit":"","hint":"Both groups need to open the same files.","explanation":"Read access lets members open the magazine. Editors also need write access to save changes."}]},{"name":"Internet access","items":[{"prompt":"A coach sends its position throughout a journey. There is mobile coverage along the route and Wi-Fi only at stops. Which connection fits?","format":"choice","options":["A cellular modem with a mobile data plan","A Wi-Fi adapter using access points at stops","A dedicated cable between the two terminals"],"key":0,"answer":"A cellular modem with a mobile data plan","unit":"","hint":"The coach must send updates while moving between stops.","explanation":"A cellular modem uses nearby base stations as the coach moves. The access points only cover stops, and a fixed line joins fixed locations."},{"prompt":"A cabin has a copper telephone line with a DSL service. Which part of the home gateway converts data to and from signals suitable for that line?","format":"choice","options":["The wireless access point","The Ethernet switch","The built-in DSL modem"],"key":2,"answer":"The built-in DSL modem","unit":"","hint":"Separate the link to the provider from the connections inside the cabin.","explanation":"The modem modulates and demodulates signals on the telephone line. The switch handles local Ethernet frames and the access point connects wireless devices."},{"prompt":"A school has working Wi-Fi and a router. It has no connection beyond its site. What must it arrange to reach public websites?","format":"choice","options":["A faster switch between the classrooms","A second wireless access point in the hall","An Internet connection from a service provider"],"key":2,"answer":"An Internet connection from a service provider","unit":"","hint":"Which change would carry traffic off the school site?","explanation":"An Internet service provider connects the school to the Internet. Extra local equipment alone cannot supply that service."},{"prompt":"On a field trip a phone shares its mobile data with a tablet over Wi-Fi. The phone loses mobile coverage. Why do new web pages stop loading?","format":"choice","options":["The tablet must now be outside Wi-Fi range.","The phone has lost its route to the Internet.","The tablet needs its own SIM to use the phone."],"key":1,"answer":"The phone has lost its route to the Internet.","unit":"","hint":"Trace the two links from the tablet to the web.","explanation":"The tablet can still reach the phone over Wi-Fi. The phone needs mobile coverage for the next part of the journey."}]}],"cards":[{"front":"Which two features typically distinguish a LAN from a WAN?","back":"A LAN covers a small area and one organisation usually manages the equipment. A WAN spans larger areas and often uses leased links to connect LANs."},{"front":"A shop links tills to its printer and sends totals to a branch in another city. Classify the two networks.","back":"The tills and printer share a LAN. The link between branches is part of a WAN because it connects networks in different cities."},{"front":"Three office LANs use two WAN links, A–B and B–C. If B–C fails, can C still use its own local printer and send files to A?","back":"C can still print locally. It cannot send files to A because the failed link breaks its only route, C → B → A."},{"front":"A single building has 600 wireless devices. Does the number of devices or the use of Wi-Fi make this a WAN?","back":"No. A network in one building under one organisation can be a wireless LAN (WLAN). Wi-Fi uses radio waves. Device count alone tells you little about coverage."}]},{"name":"Clients and servers","skills":[{"name":"Client and server roles","items":[{"prompt":"A kiosk asks a ticket server for the seats still available. The server sends a list. Which device acts as the client in this exchange?","format":"choice","options":["The ticket server, because it sends the list","The kiosk, because it requests a service","The switch, because it carries the request"],"key":1,"answer":"The kiosk, because it requests a service","unit":"","hint":"Sending data is part of both roles. Who asked for the service?","explanation":"The kiosk requests the seat list, so it is the client. The ticket server provides the requested service. The switch just forwards frames."},{"prompt":"A web server receives an order from a phone. It then asks a database server to check stock. What is the web server’s role in the stock check?","format":"choice","options":["A client requesting stock information","A router forwarding a stock request","A server supplying stock information"],"key":0,"answer":"A client requesting stock information","unit":"","hint":"Consider only the second exchange. Which machine asks for stock information?","explanation":"The web server makes a new request to the database, so it acts as a client in that exchange. It still provides the web service to the phone."},{"prompt":"A pupil uploads a video from a laptop to the school file server. The laptop asks the server to store it. Which is the client?","format":"choice","options":["The switch carrying the upload","The laptop","The file server"],"key":1,"answer":"The laptop","unit":"","hint":"Who requests the service, even when most data travels away from them?","explanation":"The laptop requests storage, so it is the client. Sending the video does not make it the server."},{"prompt":"A library PC runs a print service for the class. Other PCs ask it to queue worksheets. What role does the library PC play for these requests?","format":"choice","options":["Print client","Network switch","Print server"],"key":2,"answer":"Print server","unit":"","hint":"Identify the device that manages the jobs for others.","explanation":"The library PC provides a service to the requesting PCs. An ordinary PC can run server software."}]},{"name":"Peer-to-peer sharing","items":[{"prompt":"Two musicians share recordings directly between their laptops. Either can request or supply a track. What makes this peer-to-peer?","format":"choice","options":["Each laptop connects to the same wireless access point.","Each laptop can serve files as well as request them.","Each laptop has the same recording software installed."],"key":1,"answer":"Each laptop can serve files as well as request them.","unit":"","hint":"Think about where the recordings come from when a musician requests one.","explanation":"Both laptops can provide and request recordings without a dedicated file server. Sharing an access point or an application does not determine those roles."},{"prompt":"Each editor shares files on a peer-to-peer network. The PC holding the only copy of a poster goes offline. What changes for the other PCs?","format":"choice","options":["They can retrieve the poster from any remaining peer.","They lose access to the poster but can still share their own files.","They lose access to all shared files across the network."],"key":1,"answer":"They lose access to the poster but can still share their own files.","unit":"","hint":"Which computer actually holds the requested file?","explanation":"The poster is unavailable because its host is offline. Other peers can still provide their files. Peer-to-peer sharing does not automatically replicate every file."},{"prompt":"Three laptops share recordings directly as peers. A and B each hold a full copy of a song. A shuts down. How can C still get the song?","format":"choice","options":["Wait for A because it shared the song first","Ask the switch for its saved copy","Request the copy shared by B"],"key":2,"answer":"Request the copy shared by B","unit":"","hint":"Which device still holds the entire file and can serve it?","explanation":"B can supply its own copy directly to C. A peer that shared a file first need not stay online once others have copies."},{"prompt":"Each drama club PC shares its own folder directly with the others. There is no central account system. Where must access for a new member be set?","format":"choice","options":["On each PC sharing a folder with the member","Only on the new member’s PC","Only on the switch connecting the PCs"],"key":0,"answer":"On each PC sharing a folder with the member","unit":"","hint":"Which machines control the folders being opened?","explanation":"Each peer controls access to its own files. A change on one PC does not update the permissions on the others."}]},{"name":"Where processing happens","items":[{"prompt":"A library terminal runs a remote desktop. A reader sorts a large table in the remote spreadsheet. Where is the sort performed?","format":"choice","options":["On the switch carrying the display updates","On the server running the spreadsheet","On the terminal displaying the rows"],"key":1,"answer":"On the server running the spreadsheet","unit":"","hint":"Distinguish the device handling input from the machine running the application.","explanation":"The thin client sends the sort command to the server. The server performs the sort and sends back an updated display."},{"prompt":"A camera crew uses a thick client to edit footage kept on a server. Which observation best supports the description ‘thick client’?","format":"choice","options":["It can render a downloaded clip while disconnected.","It uses a network login to open the shared folder.","It has a large, high-resolution display."],"key":0,"answer":"It can render a downloaded clip while disconnected.","unit":"","hint":"Which observation tells you where the editing software actually runs?","explanation":"Rendering offline needs local processing. Both thin and thick clients can use a large display or log in to a server."},{"prompt":"A pupil switches off all network links on a tablet. A drawing app still applies filters to a saved photo. Where are the filters computed?","format":"choice","options":["On the school file server","On the tablet","On the wireless access point"],"key":1,"answer":"On the tablet","unit":"","hint":"Which device can still read the photo and run the app?","explanation":"The tablet can process the image while disconnected. A server might store a copy later, but it cannot run this offline edit."},{"prompt":"A lab runs a simulation on a server. Thin clients display results. The network is fast but the server CPU is overloaded. What helps most?","format":"choice","options":["Fit faster CPUs to the thin clients","Increase the speed of the network switch","Increase the server’s processing power"],"key":2,"answer":"Increase the server’s processing power","unit":"","hint":"Which part carries out the simulation for the whole class?","explanation":"The server runs all the calculations. Faster client CPUs or links cannot remove a shortage of processing power there."}]}],"cards":[{"front":"How do computers share files in a peer-to-peer network?","back":"Each peer can request files from another computer or supply its own shared files directly. No dedicated file server is needed."},{"front":"A lab needs one set of user permissions and one nightly backup for all project files. Which model fits and why?","back":"Client–server. Store the projects on a file server so an administrator can manage permissions and back up all files centrally."},{"front":"A thin client displays a spreadsheet running on a server. Trace what happens when the user edits a cell.","back":"The thin client sends the edit to the server. The server runs the spreadsheet, recalculates the values and sends the updated display back."},{"front":"A laptop downloads files from a server but edits them locally while offline. Must it be a thin client?","back":"No. Processing files locally is typical of a thick client. Using a server for storage alone does not make a device a thin client."}]},{"name":"Network topologies","skills":[{"name":"Bus transmission","items":[{"prompt":"A, B and C share a bus. A sends a unicast frame to C. What happens at B under normal operation?","format":"choice","options":["B sees no signal because the frame is addressed to C.","B must receive and retransmit the frame for C to get it.","B sees the frame but discards it after checking the destination."],"key":2,"answer":"B sees the frame but discards it after checking the destination.","unit":"","hint":"Distinguish a signal reaching a network card from that card accepting a frame.","explanation":"The signal travels along the common cable. B’s network card checks the destination MAC address and discards the frame because it is for C."},{"prompt":"A technician removes a terminator from one end of a coaxial Ethernet bus. Why might stations now receive damaged frames?","format":"choice","options":["Stations can transmit only towards the remaining terminator.","Frames lose their destination addresses at the end.","Signals can reflect from the cable end and interfere."],"key":2,"answer":"Signals can reflect from the cable end and interfere.","unit":"","hint":"Think about what happens to an electrical signal at the end of the backbone.","explanation":"A terminator absorbs the arriving signal. Without it, a reflected signal can overlap later transmissions on the shared cable and corrupt them."},{"prompt":"A lab PC is halfway along a classic coaxial bus. It sends a frame to the PC at the left end. Which way does the signal travel?","format":"choice","options":["To the left first, then back to the right","Towards both ends","Only to the left"],"key":1,"answer":"Towards both ends","unit":"","hint":"Does the cable itself read the address on the frame?","explanation":"The signal spreads in both directions from the sender. The destination address tells devices which one should accept it."},{"prompt":"On a bus, PCs are attached along one continuous cable. A PC in the middle powers off. The cable and both terminators stay intact. What happens?","format":"choice","options":["The other PCs can still exchange frames.","Frames stop at the PC that is off.","The bus splits into two separate networks."],"key":0,"answer":"The other PCs can still exchange frames.","unit":"","hint":"Does each PC have to pass the signal on to its neighbour?","explanation":"The signal travels along the shared cable. It does not need a powered PC at each connection to relay it."}]},{"name":"Star and hybrid faults","items":[{"prompt":"Four PCs each have their own cable to one switch in a star. Which single fault would stop every pair of PCs communicating?","format":"choice","options":["The central switch loses power.","One workstation’s cable breaks.","One workstation’s network card fails."],"key":0,"answer":"The central switch loses power.","unit":"","hint":"Trace a path between two PCs that are still powered on.","explanation":"All paths in this star pass through the switch. A broken spoke or a failed network card isolates one PC while the other three can still exchange frames."},{"prompt":"A hybrid network has three room switches joined in a line A–B–C. PCs form a star in each room. The A–B link breaks. Which exchange still works?","format":"choice","options":["A PC in A sends a file to a PC in C.","A PC in B sends a file to a PC in C.","A PC in B sends a file to a PC in A."],"key":1,"answer":"A PC in B sends a file to a PC in C.","unit":"","hint":"Remove one line from the diagram. Which room switches are still joined?","explanation":"B and C still have a direct link. Room A keeps its own star, but its only route to the rest of the network has failed."},{"prompt":"In a wired star each desk has one cable to a switch. Only desk 3 loses its link. All other desks still communicate. Which fault fits?","format":"choice","options":["The cable at desk 5 has been cut.","The central switch has lost all power.","The cable at desk 3 has come loose."],"key":2,"answer":"The cable at desk 3 has come loose.","unit":"","hint":"Match the number of affected desks to the part that failed.","explanation":"A loose cable isolates its own desk. If the switch lost all power, none of the desks could use it."},{"prompt":"Three labs each have a star around a switch. The switches form a triangle. Link A–C fails. With rerouting available, how can A still reach C?","format":"choice","options":["Directly over the failed A–C cable","It cannot reach C until A–C is repaired.","Through B using A–B and B–C"],"key":2,"answer":"Through B using A–B and B–C","unit":"","hint":"Sketch the three switches and cross out the broken link.","explanation":"The triangle leaves a second path through B. The individual stars can use that path to reach the other labs."}]},{"name":"Mesh links","items":[{"prompt":"Four weather stations form a full mesh. Each pair shares one two-way link. How many links are there?","format":"choice","options":["6 links","12 links","4 links"],"key":0,"answer":"6 links","unit":"","hint":"If you count the links at each station, how often do you count one cable?","explanation":"Each of four stations connects to three others. That gives 12 endpoints. Each link joins two endpoints, so there are 12 ÷ 2 = 6 links."},{"prompt":"A full mesh joins five routers. A sixth router must have a direct link to every other router. How many extra two-way links are needed?","format":"choice","options":["15 links","5 links","6 links"],"key":1,"answer":"5 links","unit":"","hint":"Keep all existing links in place. Count the neighbours of the new router.","explanation":"The new router needs one direct link to each of the five existing routers. The completed mesh has 15 links in total, but ten were already there."},{"prompt":"Four school buildings need a full mesh. They already have links AB, AC, AD, BC and CD. Which direct link is missing?","format":"choice","options":["BD","CD","AB"],"key":0,"answer":"BD","unit":"","hint":"List the neighbours of each building. Does each have a link to all three others?","explanation":"B has direct links to A and C but none to D. Adding BD completes the mesh."},{"prompt":"Six routers form a full mesh with one link per pair. One router and its links are removed. How many direct links does each remaining router have?","format":"choice","options":["10 links","5 links","4 links"],"key":2,"answer":"4 links","unit":"","hint":"Count the other routers that one remaining router can reach directly.","explanation":"Five routers remain. Each connects to the other four. Ten is the number of links across the whole remaining mesh."}]}],"cards":[{"front":"On a bus network, how does a workstation decide whether to accept a unicast frame?","back":"The signal travels along the shared backbone. Each network interface checks the destination MAC address. The matching interface accepts the frame and others normally discard it."},{"front":"A classroom needs one faulty workstation cable to affect only that station. Which topology fits, and what failure could affect everyone?","back":"Use a star. Each workstation has its own cable to the central switch. A broken cable affects one station, but a failed switch can disconnect them all."},{"front":"How many bidirectional links connect six nodes in a full mesh? How many more are needed for a seventh node?","back":"15 links. Six nodes each connect to five others, counting every link twice, so 6 × 5 ÷ 2 = 15. A seventh node needs six additional links."},{"front":"Two star networks have a single link between their switches. Does this hybrid design provide a backup route between rooms?","back":"No. All traffic between rooms uses the same link. If it fails, each star may still work locally but the rooms cannot communicate."}]},{"name":"Network hardware","skills":[{"name":"Forwarding frames","items":[{"prompt":"A switch receives a frame from PC X on port 1. Its table lists PC Y on port 3. The frame is addressed to Y. What does the switch do?","format":"choice","options":["Learn Y on port 1 and forward only to port 3","Learn X on port 1 and forward only to port 3","Learn X on port 1 and send to every other port"],"key":1,"answer":"Learn X on port 1 and forward only to port 3","unit":"","hint":"Separate the source address used for learning from the address used for forwarding.","explanation":"The source MAC tells the switch where X is. The destination MAC already has an entry for port 3, so the switch sends the frame down that port only."},{"prompt":"Two Ethernet segments share a link. Which device can learn MAC addresses and keep traffic between two known hosts on the same segment from crossing the link?","format":"choice","options":["A hub","A repeater","A bridge"],"key":2,"answer":"A bridge","unit":"","hint":"The device must decide whether to forward a frame by reading its destination.","explanation":"A bridge checks its MAC address table and filters local traffic. A repeater or hub regenerates signals without making a forwarding decision for each destination."},{"prompt":"The school moves a PC from switch port 2 to port 7. The PC sends a frame. How can the switch update its entry for that PC?","format":"choice","options":["Pair the destination MAC address with port 7","Keep the source MAC address on port 2","Pair the source MAC address with port 7"],"key":2,"answer":"Pair the source MAC address with port 7","unit":"","hint":"Which address belongs to the device that just sent the frame?","explanation":"The switch learns a sender’s location from the source MAC address and the port where the frame arrived."},{"prompt":"A switch has four active ports on one LAN. A frame arrives on port 1 for a single MAC address absent from its table. Which ports normally send it on?","format":"choice","options":["Ports 2, 3 and 4","No ports until the address is learned","Port 1 only"],"key":0,"answer":"Ports 2, 3 and 4","unit":"","hint":"Which ports could lead to a receiver whose location is unknown?","explanation":"The switch copies the frame to every other port on that LAN. The receiver may be behind any of them."}]},{"name":"Connecting a device","items":[{"prompt":"A café has a wired LAN. Tablets already have Wi-Fi adapters. What should the café connect to its switch to let the tablets join that LAN by radio?","format":"choice","options":["A second wired Ethernet switch","A wireless access point","A wired Ethernet repeater"],"key":1,"answer":"A wireless access point","unit":"","hint":"Which end of the link still needs to send and receive radio signals?","explanation":"The access point links wireless stations to the wired LAN. A second wired switch or repeater still leaves the tablets without a radio link."},{"prompt":"A desktop has only a wired network card. Laptops nearby use the office Wi-Fi. Which addition lets the desktop join the same network without a cable?","format":"choice","options":["A wireless network interface card","A modem for the office telephone line","A second wired network interface card"],"key":0,"answer":"A wireless network interface card","unit":"","hint":"The office already provides Wi-Fi. Which part is missing at the desktop?","explanation":"A wireless network interface card lets the desktop exchange radio signals with the existing access point. A telephone modem connects to a different medium."},{"prompt":"A thin laptop has Wi-Fi and USB ports but no Ethernet socket. The exam room allows only wired Ethernet. What lets it use the cable?","format":"choice","options":["A wireless access point","A USB Ethernet adapter","A USB Wi-Fi adapter"],"key":1,"answer":"A USB Ethernet adapter","unit":"","hint":"Match the laptop’s available port to the required network medium.","explanation":"A USB Ethernet adapter adds a wired network interface. The other devices provide wireless connections."},{"prompt":"A school PC is sending a frame over Ethernet. What does its wired network interface card do?","format":"choice","options":["Choose a route between distant networks","Look up a website’s IP address in DNS","Transmit the frame as signals on the cable"],"key":2,"answer":"Transmit the frame as signals on the cable","unit":"","hint":"Focus on the connection between the PC and its cable.","explanation":"The network interface sends the frame over the physical link. A router selects routes and DNS handles name lookups."}]},{"name":"Routing a packet","items":[{"prompt":"A laptop sends a packet to a server on another network via its default gateway. Whose MAC address is the destination in the first Ethernet frame?","format":"choice","options":["The interface of the remote server","The local interface of the gateway router","The management interface of the local switch"],"key":1,"answer":"The local interface of the gateway router","unit":"","hint":"An Ethernet frame carries the packet across just the first local link.","explanation":"The next hop is the local router, so the frame uses that interface’s MAC address. The packet inside still carries the remote server’s destination IP address."},{"prompt":"A router receives a packet bound for a different network. Which information does it normally compare with its routing table to choose the next hop?","format":"choice","options":["The packet’s destination IP address","The incoming frame’s source MAC address","The incoming frame’s destination MAC address"],"key":0,"answer":"The packet’s destination IP address","unit":"","hint":"The incoming frame has reached its local destination. What still identifies the remote host?","explanation":"The router matches the destination IP against network prefixes in its routing table. It can then put the packet into a new frame for the next link."},{"prompt":"A router forwards a lab PC’s packet to a remote server without translating addresses. Which destination IP does the packet carry on the next link?","format":"choice","options":["The router’s own IP address","The remote server’s IP address","The sending PC’s IP address"],"key":1,"answer":"The remote server’s IP address","unit":"","hint":"Separate the packet’s final destination from the next stop on its route.","explanation":"The destination IP stays with the packet across this router. The next link uses a new frame for delivery to the next device."},{"prompt":"A lab PC sends local traffic directly and all other traffic to its gateway. The gateway goes offline. Which device can the PC still reach?","format":"choice","options":["A public web server on the Internet","A server on a different school subnet","A working printer on its own subnet"],"key":2,"answer":"A working printer on its own subnet","unit":"","hint":"Which destination uses the direct route?","explanation":"The PC can send frames directly to the local printer. Both other destinations require the missing gateway."}]}],"cards":[{"front":"Which address does a switch use to forward a known unicast frame, and how does it learn its forwarding table?","back":"It looks up the destination MAC address to choose the output port. It learns entries by recording each incoming frame’s source MAC address and input port."},{"front":"A school wants tablets to join its existing wired LAN by radio. What hardware is needed at the tablet and on the LAN?","back":"A wireless network interface card (WNIC) on each tablet and a wireless access point (WAP) connected to the LAN. The WAP forwards frames between wireless and wired devices."},{"front":"A PC sends a packet off its subnet. Which device receives the first local frame, and how does that device choose the next hop?","back":"The PC sends the frame to its default gateway using the router’s MAC address. The router looks up the packet’s destination IP address in its routing table to choose the next hop or interface."},{"front":"A repeater is installed to stop local traffic crossing between two LAN segments. Why will it fail, and which device can filter the frames?","back":"A repeater regenerates signals without checking destinations. A bridge checks MAC addresses and filters out frames that can stay on their own segment."}]},{"name":"Wired and wireless media","skills":[{"name":"Copper and fibre","items":[{"prompt":"A cable must cross a factory floor near motors that cause strong electromagnetic interference. Which link is least affected?","format":"choice","options":["Twisted-pair copper carrying electrical signals","Coaxial copper carrying electrical signals","Optical fibre carrying pulses of light"],"key":2,"answer":"Optical fibre carrying pulses of light","unit":"","hint":"Which signal can travel along the cable without relying on an electrical current?","explanation":"Fibre carries light, so electrical noise from the motors does not interfere with the signal in the fibre. Twisting or shielding can reduce noise in copper links."},{"prompt":"A desk PC and a switch have spare copper Ethernet ports. The 5 m route is free of interference. Why choose twisted pair over fibre for this link?","format":"choice","options":["It plugs into both devices without optical converters.","It carries light and ignores all electrical interference.","It supports longer cable runs than fibre at the same speed."],"key":0,"answer":"It plugs into both devices without optical converters.","unit":"","hint":"Consider the existing ports and the hardware each option needs.","explanation":"A copper patch cable uses both existing ports. Fibre would need compatible optical interfaces or converters, adding equipment for a very short run."},{"prompt":"A school needs one 250 m cable run with no equipment in between. Its copper kit supports up to 100 m and its fibre kit up to 500 m. Which fits?","format":"choice","options":["One copper link","Two 125 m copper cables joined end to end","One fibre link"],"key":2,"answer":"One fibre link","unit":"","hint":"Compare the whole distance between powered devices with each limit.","explanation":"The 250 m run is within the fibre limit. Joining copper cables does not regenerate the signal or reset the 100 m limit."},{"prompt":"A school link changes from twisted pair to optical fibre. What changes in the way the cable carries bits?","format":"choice","options":["Light pulses are replaced by electrical signals.","Electrical signals are replaced by light pulses.","Radio waves replace the signals in copper."],"key":1,"answer":"Electrical signals are replaced by light pulses.","unit":"","hint":"Think about the material carrying the signal in each cable.","explanation":"Copper carries changing electrical signals. Optical fibre guides light along the cable."}]},{"name":"Wireless access","items":[{"prompt":"A museum moves its ticket desks to different rooms each week. All rooms have good Wi-Fi. Which benefit of Wi-Fi matters most here?","format":"choice","options":["The desks can keep working if all access points fail.","Each desk gets a dedicated share of the radio channel.","The desks can move without rerouting data cables."],"key":2,"answer":"The desks can move without rerouting data cables.","unit":"","hint":"What work would staff have to repeat after moving a wired desk?","explanation":"Wi-Fi uses radio waves, so moving a desk need not involve moving a cable. Nearby devices can share airtime, and the desks still need a working access point."},{"prompt":"A hall’s Wi-Fi works well when empty. During a show, 100 phones stream through one radio channel. The wired uplink has spare capacity. Why might each phone slow down?","format":"choice","options":["More phones must share the same amount of airtime.","The phones are each assigned a dedicated frequency.","The wired uplink must reduce its line speed for every phone."],"key":0,"answer":"More phones must share the same amount of airtime.","unit":"","hint":"Look for the part of the path where devices compete to transmit.","explanation":"Only so much data can cross a shared radio channel each second. More active users leave less airtime per phone even if the wired link can carry more traffic."},{"prompt":"A tablet has a strong Wi-Fi signal in the library but a weak one behind a thick concrete wall. Other devices are idle. What is the likely cause?","format":"choice","options":["Too many users share the channel.","The wall weakens the radio signal.","The Internet service is too slow."],"key":1,"answer":"The wall weakens the radio signal.","unit":"","hint":"What changes along the path from the access point to the tablet?","explanation":"A wall can absorb or reflect radio waves. A slow Internet service would not explain a drop in local signal strength."},{"prompt":"Two classrooms use the same Wi-Fi channel. Local transfers slow down when both rooms are busy. Other channels are clear. What could help?","format":"choice","options":["Increase the school’s Internet speed","Use separate, non-overlapping channels","Give both networks the same name"],"key":1,"answer":"Use separate, non-overlapping channels","unit":"","hint":"Think about which radio transmissions have to wait for one another.","explanation":"Nearby devices using one channel share airtime. Separate channels let the rooms transmit with less competition."}]},{"name":"Long-distance links","items":[{"prompt":"A new tower blocks the direct path between two rooftop microwave dishes. Which change most directly restores a clear signal path?","format":"choice","options":["Install a faster switch at each end of the link.","Fit a relay with a clear view of both dishes.","Increase the data rate on the blocked link."],"key":1,"answer":"Fit a relay with a clear view of both dishes.","unit":"","hint":"Identify the physical obstacle before considering how many bits can be sent.","explanation":"Directional microwave links usually need line of sight. A relay can create two clear paths around the tower. Faster switches leave the obstacle in place."},{"prompt":"A satellite link has a one-way signal delay of 240 ms. What is the shortest time for a request and its reply over the same path, ignoring all other delays?","format":"choice","options":["480 ms","240 ms","120 ms"],"key":0,"answer":"480 ms","unit":"","hint":"Trace the outward journey and the return journey separately.","explanation":"The request takes 240 ms to reach the far end. The reply takes another 240 ms, so the minimum round trip is 480 ms."},{"prompt":"Two schools can link by direct microwave over 5 km or by satellite over 72,000 km. At the same signal speed, which path has less travel delay?","format":"choice","options":["The satellite link","Both have the same delay.","The direct microwave link"],"key":2,"answer":"The direct microwave link","unit":"","hint":"Which quantity still differs when the signals travel at equal speed?","explanation":"Travel time is distance divided by signal speed. The trip up to a satellite and back covers a much longer distance."},{"prompt":"A field station has a satellite link with a high data rate but a long delay each way. Which school activity is least affected by the delay?","format":"choice","options":["Playing a live duet with the music room","Controlling a robot by live video","Uploading weather records overnight"],"key":2,"answer":"Uploading weather records overnight","unit":"","hint":"Which task can finish without a quick response from the other end?","explanation":"An overnight upload can tolerate a wait. Musicians and robot operators depend on rapid feedback to stay in time."}]}],"cards":[{"front":"What carries data through copper cable, optical fibre and Wi-Fi respectively?","back":"Copper carries electrical signals. Optical fibre carries light pulses. Wi-Fi uses radio waves."},{"front":"Two buildings need a high-capacity link near motors that cause electrical interference. Choose a cable and give one trade-off.","back":"Use optical fibre. It supports high bandwidth and electrical interference does not affect its light pulses. Specialist splicing equipment and skills can make installation costly."},{"front":"A signal takes 240 ms to reach a satellite ground station. A reply takes the same route. Ignoring processing time, what is the minimum round trip?","back":"480 ms. Count both the outward and return journeys, each taking 240 ms."},{"front":"Two rooftop microwave dishes face each other but a hill blocks the path. Why might buying a higher-bandwidth link alone fail?","back":"Directional microwave links usually need line of sight. Extra bandwidth cannot remove the obstruction. Raise the dishes or add a relay station to give each link a clear path."}]},{"name":"Ethernet and collisions","skills":[{"name":"Carrier sensing","items":[{"prompt":"A PC on a shared half-duplex Ethernet segment has a frame ready. It senses another transmission. What should it do?","format":"choice","options":["Start transmitting and check for a collision later","Send a jam signal to interrupt the transmission","Wait for an idle medium and the required gap"],"key":2,"answer":"Wait for an idle medium and the required gap","unit":"","hint":"Another station is already transmitting. Has there been a collision yet?","explanation":"Carrier sensing tells the PC that the medium is busy. It waits until the line is idle and the required gap has elapsed. There is no collision to signal."},{"prompt":"A recorder on shared half-duplex Ethernet senses an idle cable. The required gap has elapsed. What should it do as it sends the frame?","format":"choice","options":["Ignore other signals until the frame ends","Monitor the medium for signs of a collision","Ask the switch to reserve the cable"],"key":1,"answer":"Monitor the medium for signs of a collision","unit":"","hint":"Hearing silence before sending does not guarantee silence a moment later.","explanation":"The recorder can start sending, but must still detect collisions during transmission. Another station may have started before its signal reached the recorder."},{"prompt":"In a lab demo, a PC listens to a shared Ethernet cable before sending its first bit. Which part of CSMA/CD is this?","format":"choice","options":["Collision detection","Multiple access","Carrier sense"],"key":2,"answer":"Carrier sense","unit":"","hint":"Has the PC started transmitting yet?","explanation":"Carrier sense checks whether the cable is busy. Collision detection checks for overlapping signals while the PC is sending."},{"prompt":"Four lab PCs share a half-duplex Ethernet bus. A is sending to B. Why must C wait before sending to D?","format":"choice","options":["Both pairs use the same cable.","D must forward A's frame first.","B must approve every new sender."],"key":0,"answer":"Both pairs use the same cable.","unit":"","hint":"Trace how far A's signal travels on a bus.","explanation":"A's signal travels along the whole bus. Choosing a different destination does not give C a separate channel."}]},{"name":"Collision risk","items":[{"prompt":"Two PCs at opposite ends of a shared Ethernet bus both sense silence, then their frames collide. How is this possible?","format":"choice","options":["Each starts sending before the other’s signal arrives.","Both frames must have the same destination address.","Both PCs must have chosen the same source address."],"key":0,"answer":"Each starts sending before the other’s signal arrives.","unit":"","hint":"A signal takes time to travel from one end of the bus to the other.","explanation":"Both PCs can start during the propagation delay. Their signals then overlap on the same medium. The addresses in the frames do not cause that overlap."},{"prompt":"A PC now has a dedicated full-duplex Ethernet link to a switch. Why can it send while the switch sends back, without CSMA/CD?","format":"choice","options":["The PC waits for a token before receiving data.","The link carries traffic in both directions at once.","The switch gives the PC a longer backoff time."],"key":1,"answer":"The link carries traffic in both directions at once.","unit":"","hint":"Compare how the two directions use a full-duplex link and a shared bus.","explanation":"The two ends can transmit simultaneously without competing for one shared channel. This removes the collision condition that CSMA/CD deals with."},{"prompt":"In a shared Ethernet simulation, A sends from 0 to 10 µs. Its signal takes 4 µs to reach B. When could B still sense an idle bus and risk a collision?","format":"choice","options":["At 6 µs","At 8 µs","At 2 µs"],"key":2,"answer":"At 2 µs","unit":"","hint":"Work out when the first bit reaches B.","explanation":"At 2 µs, A is sending but its signal has yet to reach B. At 6 µs and 8 µs B can already sense A's transmission."},{"prompt":"Two lab PCs send frames to one printer at the same time. Each device has its own full-duplex link to a switch. What can the switch do?","format":"choice","options":["Queue one frame while sending the other.","Send both frames down the same link at once.","Ask both PCs to back off after a collision."],"key":0,"answer":"Queue one frame while sending the other.","unit":"","hint":"Where do the frames first need the same outgoing link?","explanation":"The frames arrive on separate links without colliding. The switch can hold one frame until the printer link is free."}]},{"name":"Collision recovery","items":[{"prompt":"A station detects a collision while sending a frame on shared half-duplex Ethernet. What should it do before waiting to retry?","format":"choice","options":["Finish the whole frame and request a receipt","Stop sending frame data and send a jam signal","Switch the destination and resend immediately"],"key":1,"answer":"Stop sending frame data and send a jam signal","unit":"","hint":"Other stations also need to recognise the failed transmission.","explanation":"A jam signal makes the collision detectable across the segment. The station abandons the damaged frame, backs off, then senses the medium again before retrying."},{"prompt":"After a collision, two stations always wait exactly the same time and collide again. What change reduces the chance of this repeating?","format":"choice","options":["Let each station choose a random backoff time.","Ask both stations to retry as soon as the jam ends.","Give both stations the same longer delay."],"key":0,"answer":"Let each station choose a random backoff time.","unit":"","hint":"The problem is the two retries starting together, even after a long wait.","explanation":"Independent random delays make it less likely that both retries start together. After backing off, each station checks that the medium is free before sending."},{"prompt":"Two lab PCs choose random delays after a collision on shared Ethernet. Could their next attempts collide too?","format":"choice","options":["Yes, both could pick the same delay.","No, their MAC addresses decide the order.","No, each PC gets a unique time slot."],"key":0,"answer":"Yes, both could pick the same delay.","unit":"","hint":"Think of two people rolling separate dice.","explanation":"The PCs choose independently, so their delays can match. Random backoff reduces the chance of another collision without ruling it out."},{"prompt":"A lab PC's backoff timer ends after an Ethernet collision. Another PC is now sending on the shared cable. What should the first PC do?","format":"choice","options":["Send a jam signal to claim its turn.","Retry immediately because its timer ended.","Wait for an idle cable and the required gap."],"key":2,"answer":"Wait for an idle cable and the required gap.","unit":"","hint":"Does a retry give the PC priority over a frame already in progress?","explanation":"The timer tells the PC when it can try again. It must still sense the cable and let the current transmission finish before the gap begins."}]}],"cards":[{"front":"In shared half-duplex Ethernet, what does the carrier-sense step of CSMA/CD do?","back":"A station listens for another transmission. If the medium is busy, it waits. It can transmit once the medium is idle and the required gap has elapsed."},{"front":"On a shared Ethernet cable, two stations both sense an idle line and transmit. Why can a collision still occur?","back":"Propagation takes time. One station may start before the other station’s signal reaches it, so the signals can overlap on the shared cable."},{"front":"In shared half-duplex Ethernet, trace the actions of a station from detecting a collision to retrying the frame.","back":"Stop sending the frame and send a jam signal. Wait for a random backoff period, sense the medium again and retry when idle. Random delays reduce repeated collisions."},{"front":"Two devices use a dedicated full-duplex Ethernet link. Should they still run CSMA/CD on this link?","back":"No. Full duplex lets both devices send and receive simultaneously, so they do not compete for one shared transmission channel."}]},{"name":"IP addresses and subnets","skills":[{"name":"IP address formats","items":[{"prompt":"A camera’s setup screen asks for an IPv4 address in dotted decimal. Which entry has the correct format?","format":"choice","options":["192.168.12.6","192.168.12.256","192.168.12.6.1"],"key":0,"answer":"192.168.12.6","unit":"","hint":"Check both the number of groups and the range of an eight-bit unsigned value.","explanation":"IPv4 has four eight-bit groups, each written as a decimal number from 0 to 255. 256 is too large, and five groups would exceed 32 bits."},{"prompt":"A sensor’s address is 2001:0db8:0000:0000:0000:0000:0000:00af. How many bits does this full IPv6 address represent?","format":"choice","options":["128 bits","32 bits","64 bits"],"key":0,"answer":"128 bits","unit":"","hint":"Each hexadecimal digit represents four bits. Ignore the separators.","explanation":"There are eight groups of four hexadecimal digits. Each group holds 16 bits, giving 8 × 16 = 128 bits. IPv4 uses 32 bits."},{"prompt":"A school router stores each IPv4 address as raw bits. How many bytes does one address occupy without any extra data?","format":"choice","options":["32 bytes","4 bytes","8 bytes"],"key":1,"answer":"4 bytes","unit":"","hint":"Count the bits in an IPv4 address, then convert to bytes.","explanation":"IPv4 uses 32 bits. Each byte holds 8 bits, so 32 ÷ 8 gives 4 bytes."},{"prompt":"A lab tool displays an IPv6 address in full, with all leading zeros. Which entry could be its final group?","format":"choice","options":["000af","00ag","00af"],"key":2,"answer":"00af","unit":"","hint":"Check the number of digits and the letters allowed in hexadecimal.","explanation":"Each full group has four hexadecimal digits. The letters run from a to f, so g is invalid. The five-digit entry is too long."}]},{"name":"Public and private IPs","items":[{"prompt":"Two unrelated homes each have a laptop at 192.168.1.8. Why can both laptops use that address at the same time?","format":"choice","options":["Network cards automatically give all laptops the same IP address.","Private IPv4 addresses can be reused on separate home networks.","Public IPv4 addresses need only be unique inside each home."],"key":1,"answer":"Private IPv4 addresses can be reused on separate home networks.","unit":"","hint":"Consider the boundary within which the address must identify one host.","explanation":"192.168.1.8 belongs to a private range. Each home can use it independently. For Internet access, each router can translate local addresses to a public address."},{"prompt":"A school manually fixes its printer at 10.0.0.15 and excludes it from the address pool. The printer keeps this address after every restart. How is it classified?","format":"choice","options":["Private and dynamic","Private and static","Public and static"],"key":1,"answer":"Private and static","unit":"","hint":"Judge where the address can be routed and how the school assigns it separately.","explanation":"10.0.0.15 is in a private IPv4 range. The fixed manual assignment makes it static. A dynamic address is allocated from a pool and may change."},{"prompt":"The school's Internet provider gives its router a globally routable IPv4 address from a pool. It can change on renewal. How is it classified?","format":"choice","options":["Public and dynamic","Private and dynamic","Public and static"],"key":0,"answer":"Public and dynamic","unit":"","hint":"Consider where the address works and how the provider assigns it.","explanation":"Global routing makes the address public. An address leased from a pool that can change on renewal is dynamic."},{"prompt":"The science club lists its weather server at 10.6.0.4. Why can't visitors reach the server directly at that address over the public Internet?","format":"choice","options":["The address must be assigned manually.","The address needs a matching domain name.","The address is in a private IPv4 range."],"key":2,"answer":"The address is in a private IPv4 range.","unit":"","hint":"Would changing the way the server gets its address change where it can be routed?","explanation":"10.6.0.4 is private. Public Internet routers have no route to the school's server using that address, even if a name points to it."}]},{"name":"Subnet boundaries","items":[{"prompt":"A PC uses 192.168.8.42 with mask 255.255.255.0. Which printer is on the same subnet?","format":"choice","options":["192.168.7.42","192.168.8.73","192.168.9.42"],"key":1,"answer":"192.168.8.73","unit":"","hint":"A mask byte of 255 keeps all eight bits of the corresponding address byte.","explanation":"The first three bytes form the network part. The PC and 192.168.8.73 both belong to 192.168.8.0. Matching the last byte alone does not put devices on one subnet."},{"prompt":"A classroom uses 10.0.3.0 with mask 255.255.255.128. Which address can a workstation use on that subnet?","format":"choice","options":["10.0.3.127","10.0.3.128","10.0.3.126"],"key":2,"answer":"10.0.3.126","unit":"","hint":"The last mask byte splits the range into two equal blocks. Check each block’s endpoints.","explanation":"The first block runs from 0 to 127. The network address ends in 0 and the broadcast address ends in 127. Hosts use 1 to 126. The next subnet starts at 128."},{"prompt":"A library PC uses 10.12.7.45 with mask 255.255.0.0. Which two groups form its host ID?","format":"choice","options":["10.12","12.7","7.45"],"key":2,"answer":"7.45","unit":"","hint":"Which positions does the mask leave free to vary between hosts?","explanation":"The first two groups give the network prefix. The two zero groups in the mask leave 7.45 as the host ID."},{"prompt":"Two lab printers have the same IPv4 address on one subnet. Which change fixes the clash and keeps both printers on that subnet?","format":"choice","options":["Give one printer an unused host ID.","Give one printer a different network ID.","Give both printers the same new host ID."],"key":0,"answer":"Give one printer an unused host ID.","unit":"","hint":"Which part of the address must the printers still have in common?","explanation":"The printers must share a network prefix. A different unused host ID gives each printer a unique address on that subnet."}]}],"cards":[{"front":"How many bits are in an IPv4 address and an IPv6 address? Why does this matter?","back":"IPv4 uses 32 bits and IPv6 uses 128 bits. Each extra bit doubles the number of combinations, so the theoretical address space grows from 2³² to 2¹²⁸."},{"front":"A home router gives a phone 192.168.4.23. Is this address public? What can the router do when the phone accesses an IPv4 website?","back":"No. It is a private address. Network address translation (NAT) can replace the outgoing source address with a public one and track the mapping to route replies back to the phone."},{"front":"A subnet contains 192.168.6.64 to 192.168.6.127. Which device shares it with 192.168.6.70, the one ending in .120 or .130?","back":"The device ending in .120. Both 70 and 120 are inside the block. The next block starts at 128."},{"front":"A subnet runs from 10.2.1.64 to 10.2.1.95. The first address identifies the network and the last is reserved for broadcast. Which addresses can hosts use?","back":"10.2.1.65 to 10.2.1.94. Leave the network and broadcast addresses out of the host range."}]},{"name":"Cloud computing","skills":[{"name":"Who shares the cloud","items":[{"prompt":"A hospital rents a cloud environment for its exclusive use. A supplier runs it off site. Which fact makes this a private cloud?","format":"choice","options":["A supplier maintains the physical servers.","Only this hospital can use the environment.","The servers are outside the hospital grounds."],"key":1,"answer":"Only this hospital can use the environment.","unit":"","hint":"Focus on who can use the cloud resources, independently of where they are housed.","explanation":"A private cloud is reserved for one organisation. A supplier can manage it at an external site while keeping those resources exclusive to the hospital."},{"prompt":"Anyone can subscribe to a shared cloud service. A student stores a film there and keeps it visible only to her account. Which statement is correct?","format":"choice","options":["It is a public cloud so anyone can view the film.","It is a public cloud with restricted access to the film.","It is a private cloud because the film needs a login."],"key":1,"answer":"It is a public cloud with restricted access to the film.","unit":"","hint":"Separate who can subscribe to the service from who can open a particular file.","explanation":"The service is offered to the public. File permissions can still restrict an individual film to its owner. A login alone does not create a private cloud."},{"prompt":"Anyone can read the school's open day website. Its cloud environment is reserved for the school alone. Which cloud model is this?","format":"choice","options":["Private cloud","Public cloud","Hybrid cloud"],"key":0,"answer":"Private cloud","unit":"","hint":"Who can use the cloud to host their own applications?","explanation":"The cloud is private because the school has exclusive use of it. Visitors can read pages without becoming customers of the cloud service."},{"prompt":"The yearbook team uses a public cloud drive. Everyone on the team should read a draft, but only the editor should change it. What should they adjust?","format":"choice","options":["The location of the cloud servers","The number of customers on the service","The draft's access permissions"],"key":2,"answer":"The draft's access permissions","unit":"","hint":"Think about whether the restriction applies to the service or to one document.","explanation":"The team can give the editor permission to edit and everyone else read-only access. The drive can still be a public cloud service."}]},{"name":"Scaling and costs","items":[{"prompt":"A ticket site needs ten times its usual capacity for a two-hour sale. How could cloud computing reduce the cost of handling that peak?","format":"choice","options":["Keep enough rented servers for the peak running all year.","Rent extra capacity for the sale and release it afterwards.","Copy the ticket database to more disks after the sale."],"key":1,"answer":"Rent extra capacity for the sale and release it afterwards.","unit":"","hint":"Compare the length of the peak with the time extra servers would sit idle.","explanation":"The site can add resources on demand, then stop paying for the extra compute time after the rush. Permanent peak capacity would be idle for much of the year."},{"prompt":"A design club rents four cloud machines for two hours at $1 per machine per hour. It pays one $3 download fee. What is the bill?","format":"choice","options":["$11","$20","$8"],"key":0,"answer":"$11","unit":"","hint":"Find the total machine-hours first. Check how many times the download fee applies.","explanation":"Four machines for two hours use eight machine-hours, costing $8. Add the single $3 fee once to get $11."},{"prompt":"The art club's cloud plan costs $4 a month for 10 GB, plus $1 per extra GB. It stores 13 GB all month. What is the bill?","format":"choice","options":["$3","$7","$17"],"key":1,"answer":"$7","unit":"","hint":"Which part of the storage is already covered by the monthly fee?","explanation":"Only 3 GB exceed the allowance. That adds $3 to the $4 monthly fee, giving $7."},{"prompt":"The animation club renders frames independently in the cloud. Its CPUs are all busy and disk space is plentiful. Which upgrade would help?","format":"choice","options":["More storage space","More user accounts","More processing cores"],"key":2,"answer":"More processing cores","unit":"","hint":"What would let the club work on more frames at the same time?","explanation":"Extra cores can render different frames in parallel. Extra disk space or accounts would leave the same processors doing all the work."}]},{"name":"Availability and recovery","items":[{"prompt":"A remote field team loses Internet access for hours each day. It must read its cloud maps throughout the day. Which change best meets this need?","format":"choice","options":["Download the current maps for offline use before leaving.","Pay for a larger storage allowance on the same cloud drive.","Keep a second copy on another Internet-only cloud drive."],"key":0,"answer":"Download the current maps for offline use before leaving.","unit":"","hint":"Trace the route to each copy while the team has no connection.","explanation":"An offline copy stays available on the team’s device. Extra remote capacity or a different remote provider still requires a working link."},{"prompt":"A student overwrites a project with a blank file. The cloud app syncs the new file to all devices. Which feature could restore yesterday’s work?","format":"choice","options":["More space for copies of the current file","More frequent syncing of the current file","Version history with earlier file contents"],"key":2,"answer":"Version history with earlier file contents","unit":"","hint":"What must have been saved before the overwrite took place?","explanation":"Version history keeps previous contents. Syncing or copying the latest version spreads the blank file unless an earlier version is retained separately."},{"prompt":"The school timetable runs on two cloud servers in one building. Which change could keep it online if the whole building loses power?","format":"choice","options":["Add a third server in the same building.","Serve a current copy from a second site.","Install larger disks in both servers."],"key":1,"answer":"Serve a current copy from a second site.","unit":"","hint":"Which resources would still have power during the outage?","explanation":"A second site can keep serving the timetable while the first is offline. Every server in the original building shares the same risk."},{"prompt":"The school backs up its cloud drive daily at 18:00. A poster is lost at noon on Tuesday. Which edit could the latest backup contain?","format":"choice","options":["Monday at 18:30","Monday at 17:30","Tuesday at 09:30"],"key":1,"answer":"Monday at 17:30","unit":"","hint":"Find the last backup completed before the loss.","explanation":"Monday at 18:00 was the last backup. It could include the 17:30 edit. The other edits came after it and before Tuesday's backup."}]}],"cards":[{"front":"What makes a cloud private? Must its servers be in the organisation's own building?","back":"A private cloud provides resources exclusively to one organisation. It can run on the organisation’s premises or be hosted off site by a third party."},{"front":"An animation studio needs 80 extra processors for two days each year. Why might a public cloud suit this workload?","back":"The studio can add processing power on demand, release it after rendering and pay only for use. Buying processors would leave them idle most of the year."},{"front":"A cloud job runs 2 instances for 3 hours at $1 per instance-hour. The transfer costs $2 in total. What is the total cost?","back":"$8. The 6 instance-hours cost $6. The single transfer charge adds $2."},{"front":"A file is synchronised to the cloud. Why can deleting the local copy still cause data loss? Suggest a recovery feature.","back":"Synchronisation can also copy the deletion to the cloud. Version history or a separate regular backup allows recovery of an earlier copy."}]},{"name":"The web and the Internet","skills":[{"name":"Internet services","items":[{"prompt":"A pupil reads email over the Internet using webmail in a browser, then a mail app using IMAP, a mail retrieval protocol. Which comparison is correct?","format":"choice","options":["Only the browser uses the Internet because the app uses IMAP.","Both use the Web because both can retrieve the same messages.","Both use the Internet, but only the browser uses the Web here."],"key":2,"answer":"Both use the Internet, but only the browser uses the Web here.","unit":"","hint":"Consider the service used to retrieve the messages, independently of their contents.","explanation":"The Internet carries both exchanges. The browser requests web resources over HTTP or HTTPS. The mail app uses the separate IMAP service directly."},{"prompt":"A school’s link to the public Internet fails. Pupils can still open a web page hosted on the school LAN. Why?","format":"choice","options":["A browser can request a local page over HTTP within the LAN.","The local web server replaces the school’s Internet provider.","Every web page is copied to each laptop when it joins a LAN."],"key":0,"answer":"A browser can request a local page over HTTP within the LAN.","unit":"","hint":"Where do the browser and the server sit relative to the failed link?","explanation":"HTTP works across a local network too. The browser can contact the school’s server without sending traffic through the failed external link."},{"prompt":"The school website is down. The music club still sends a recording to a remote server over the Internet using FTP. Why can this work?","format":"choice","options":["FTP sends the file through a hidden web page.","FTP needs the website only for downloads.","FTP is a separate Internet service."],"key":2,"answer":"FTP is a separate Internet service.","unit":"","hint":"Which service is the music club actually contacting?","explanation":"FTP transfers files directly between a client and a file server. A working Internet connection can carry this traffic even when the website is down."},{"prompt":"A browser in the sports hall shows a live scoreboard from an overseas web server. What role does the Internet play?","format":"choice","options":["It calculates the score shown on the page.","It carries packets between browser and server.","It chooses the page layout and text size."],"key":1,"answer":"It carries packets between browser and server.","unit":"","hint":"Separate the work of the network, browser and scoring application.","explanation":"The Internet provides a route for data. The scoring application supplies the scores and the browser displays them."}]},{"name":"URLs and DNS","items":[{"prompt":"A browser opens https://club.example.org/music/list.html with no cached address. Which part does it ask DNS to resolve?","format":"choice","options":["club.example.org/music","/music/list.html","club.example.org"],"key":2,"answer":"club.example.org","unit":"","hint":"Separate the server’s host name from the location of a resource on that server.","explanation":"DNS resolves the host name club.example.org to an IP address. The browser sends /music/list.html as the path in its HTTP request over the secure connection."},{"prompt":"A web server moves to a new IP address. Its DNS record is updated but some visitors still contact the old address. What can explain this?","format":"choice","options":["Their resolver still holds an unexpired copy of the old record.","The page’s file name fixes the server’s IP address.","A domain name must change whenever a server moves."],"key":0,"answer":"Their resolver still holds an unexpired copy of the old record.","unit":"","hint":"A resolver need not ask for a fresh address on every visit.","explanation":"A resolver can reuse a cached address until its time to live expires. Different resolvers may refresh at different times even though the domain name stays the same."},{"prompt":"A pupil follows a link from https://club.example/results to https://club.example/teams. Which part of the URL changes?","format":"choice","options":["The host name","The protocol","The path"],"key":2,"answer":"The path","unit":"","hint":"Compare the parts on either side of club.example.","explanation":"Both URLs use HTTPS and the same host. The paths /results and /teams request different resources on that host."},{"prompt":"DNS returns an IP address for the school library website. What does the browser use that address for?","format":"choice","options":["To find a book in the catalogue","To connect to the destination server","To check a reader's password"],"key":1,"answer":"To connect to the destination server","unit":"","hint":"What can a browser do before it has loaded the library page?","explanation":"The IP address gives the browser a network destination. The library application handles searches and sign-in."}]},{"name":"Bit streaming","items":[{"prompt":"A concert is streamed as it happens. The next day a pupil streams a recording of it at a chosen time. Which methods are used, in order?","format":"choice","options":["Real-time streaming for both viewings","On-demand streaming, then real-time streaming","Real-time streaming, then on-demand streaming"],"key":2,"answer":"Real-time streaming, then on-demand streaming","unit":"","hint":"Decide who controls the start time and whether the whole recording already exists.","explanation":"The first stream follows the live performance. The stored recording is available on demand, so the pupil can choose when to start watching it."},{"prompt":"A video plays at a fixed 6 Mbit/s. The connection delivers a steady 4 Mbit/s. What happens during a long stream that starts with a small buffer?","format":"choice","options":["The buffer grows by 2 Mbit each second.","Playback stays smooth once the first frame arrives.","The buffer empties and playback pauses."],"key":2,"answer":"The buffer empties and playback pauses.","unit":"","hint":"Compare how much data the player uses each second with how much arrives.","explanation":"The player uses 2 Mbit more than it receives each second. The buffer covers the shortfall only briefly. A lower bit rate could allow continuous playback."},{"prompt":"The school streams a match as it happens. Viewers see each goal a few seconds late. Why does this still count as real-time streaming?","format":"choice","options":["The stream follows the match as it unfolds.","The complete match is stored before it plays.","Every viewer starts at exactly the same time."],"key":0,"answer":"The stream follows the match as it unfolds.","unit":"","hint":"Think about the journey from the camera to a viewer's screen.","explanation":"A short delay can come from sending and buffering live video. The stream still follows the event even if some viewers join late."},{"prompt":"The drama club's video player has 6 Mbit buffered. Playback uses 2 Mbit/s. If the connection drops, how long can playback continue?","format":"choice","options":["4 seconds","3 seconds","12 seconds"],"key":1,"answer":"3 seconds","unit":"","hint":"How much data leaves the buffer each second when nothing arrives?","explanation":"The player uses 2 Mbit every second. The 6 Mbit already buffered lasts 6 ÷ 2 = 3 seconds."}]}],"cards":[{"front":"How is the World Wide Web related to the internet? Name a different internet service.","back":"The internet connects networks. The Web is a service that uses HTTP or HTTPS to access pages and other resources over it. Email is another internet service."},{"front":"A browser requests /notes/logic.html from learn.example.org over HTTPS. Which part goes to DNS and which goes in the HTTP request path?","back":"DNS resolves learn.example.org. The HTTP request carries the path /notes/logic.html so the server can locate the resource. HTTPS secures the connection."},{"front":"With no cached address or page, trace how a browser finds a web server and displays an HTTPS page.","back":"The browser uses DNS to find the IP address, establishes a secure connection and sends an HTTP request. It parses the returned HTML, fetches resources and renders the page."},{"front":"A web server changes IP address. Does the domain name have to change too? Explain why some visitors may still reach the old server.","back":"No. Update the DNS address record. Some resolvers may keep using a cached address until its time to live (TTL) expires."}]}]);

;
'use strict';

// The caller owns the Shanghai calendar day, attempt counters and persistence.
// Only an actual miss starts a schedule. Existing progress cannot imply a miss.
((root) => {
  const intervals = [1, 3, 7];
  const natural = n => Number.isSafeInteger(n) && n >= 0;
  // Keep the old strides, even though each Networks topic only has three
  // skills. Slot 4*i+3 is reserved and must never acquire a review.
  const firstSkills = Array.from({length:24},(_,i)=>i);
  const networkTopics = Array.from({length:9},(_,i)=>i+6);
  const extension = Object.freeze({
    skills:Object.freeze(networkTopics.flatMap(i=>[4*i,4*i+1,4*i+2])),
    cards:Object.freeze(networkTopics.flatMap(i=>[10*i,10*i+1,10*i+2,10*i+3])),
    complete:passed=>networkTopics.some(i=>[0,1,2].every(j=>passed?.[4*i+j]===true)),
  });
  // The bank can load after this module. Chapter 1 also runs on its own.
  const networks = () => root.GuestNetworks?.topics?.length===9 ? extension : null;
  const skillIds = () => networks() ? firstSkills.concat(extension.skills) : firstSkills;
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

  function pick(state, id, day, count) {
    if (!skill(id) || !natural(day) || !natural(count) || !count || count>size(id)) return null;
    const row = entry(state, id);
    const tries = state?.tries?.[id];
    const skip = [];
    // With just two items, avoiding an immediate repeat takes priority.
    if (row) {
      for (const i of [row.lastItem, row.sourceItem]) {
        if (skip.length < count - 1 && i < count && !skip.includes(i)) skip.push(i);
      }
    }
    // Rotate through the allowed indices. Skipping *after* selection could
    // give the same exercise on consecutive attempts around a blocked index.
    let index = (day + id + (natural(tries) ? tries : 0)) % (count - skip.length);
    for (const i of skip.sort((a, b) => a - b)) if (index >= i) index++;
    return index;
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

  root.GuestRecall = Object.freeze({record, queue, pick, remember, book, get networks(){return networks();}});

  // Guest cards have stable topic * 10 + position IDs. Skill IDs overlap,
  // so a self-rating must never update the exercise queue or daily check-in.
  const cardIds = new Set([
    0, 1, 2, 3, 10, 11, 12, 13, 20, 21, 22,
    30, 31, 32, 33, 34, 40, 41, 42, 43, 50, 51, 52, 53,
  ]);
  const allCards = new Set([...cardIds,...extension.cards]);
  const deck = () => networks() ? allCards : cardIds;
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
    ['IMAP','Internet Message Access Protocol. A way for a mail app to access messages on a server.']
  ]);
  const units=new Set(['kHz','Hz','ms','KiB','MiB','kB','MB']);
  const tokens=/CSMA\/CD|UTF[-‑]8|WLAN|LANs?|WANs?|IPv[46]|HTTPS?|IMAP|FTP|URL|WAP|WNIC|NIC|NAT|TTL|ASCII|PCM|RLE|RGB|BCD|DSL|MAC|DNS|IP|kHz|Hz|ms|KiB|MiB|kB|MB/g;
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
          if(!state.marks?.length&&!state.warmupMisses&&!state.reasoning&&!state.reasoningPending&&!state.labs&&!state.studio&&!state.days.length&&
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
      add(pair,'strong','hw-answer',raw);
      if (!correct) {
        add(pair,'span','','Correct answer');
        add(pair,'strong','hw-answer',q.answer);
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
    const ids = topics.flatMap((topic, i) => (state.chapter===2)===(i>=6) ?
      topic.cards.map((_, j) => 10 * i + j) : []);
    const seen = id => typeof state.cards?.[id] === 'boolean';
    const calendar = root.GuestCards.calendar(state, today);
    const history = Object.keys(calendar).map(Number).filter(day => day < today)
      .sort((a,b) => b-a).map(day => calendar[day]);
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
      return {id:fresh.find(id => Math.floor(id / 10) > previous) ?? fresh[0], reason:'New card'};
    }
    // A fully rated bank may be between due dates. Pick the nearest review
    // without treating this early recall as a successful scheduled review.
    const id = pool.slice().sort((a, b) => (entries.get(a)?.due ?? 0) - (entries.get(b)?.due ?? 0))[0];
    return {id:id ?? ids[0], reason:'Recall practice'};
  }

  root.GoalCard = Object.freeze({pick});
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
  function retry(detail,row,status,{check,record,offer}) {
    const form = add(detail,'form','recap-retry');
    form.autocomplete = 'off';
    const choice=row.item.format==='choice';
    let input;
    if(choice){
      input=window.GuestNetworks.choices(form,row.item,add).querySelector('input');
    }else{
      const field = add(form,'label','field');
      input = add(field,'input');
      input.placeholder = 'Try again';
      input.setAttribute('aria-label','Retry '+row.skill.name);
      input.maxLength = 32;
      input.spellcheck = false;
      input.autocapitalize = 'off';
      input.setAttribute('autocorrect','off');
      if (row.item.format==='binary') input.inputMode = 'numeric';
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
      let right;
      try { right = check(row.item,choice?window.GuestNetworks.read(form,row.item):input.value); }
      catch (error) { note.textContent = error.message; input.focus(); return; }
      const coach = window.RepairCoach;
      const code = !choice && !right && coach && Number.isInteger(row.id)
        ? coach.match(row.id,row.index,coach.normalise(row.item,input.value)) : undefined;
      const saved = record(row,right,code);
      if (right && saved) {
        status.className = 'was-fixed';
        status.textContent = 'Corrected';
        form.remove();
        note.textContent = 'Correct. Your score and review dates stay the same.';
        note.classList.add('is-fixed');
        offer?.(detail,row.id,row.index);
        note.tabIndex = -1;
        note.focus({preventScroll:true});
        return;
      }
      if (saved) {
        status.className = 'was-missed';
        status.textContent = 'Missed';
        const tip = code && coach.exercise(row.id,row.index,code)?.tip;
        note.textContent = 'Not quite. '+(tip || row.item.hint || 'Try again or check the solution.');
      } else {
        note.textContent = (right ? 'Correct.' : 'Not quite.')+' Could not save this retry.';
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

  function questions(body,options) {
    const {rows,terms,corrected,focus} = options;
    const caption = add(body,'div','recap-caption');
    add(caption,'strong','','Daily three');
    if (!rows?.length) {
      add(caption,'span','','Completed');
      add(body,'p','recap-note','Questions were not saved for this check-in.');
      return;
    }
    const score = rows.filter(row=>row.correct).length;
    add(caption,'span','','Original score · '+score+' / '+rows.length);
    const firstMiss = rows.findIndex(row=>!row.correct);
    rows.forEach((row,i) => {
      const {item,skill,correct} = row;
      const detail = add(body,'details','recap-row');
      detail.open = focus!=='card' && i===Math.max(0,firstMiss);
      const summary = add(detail,'summary');
      add(summary,'span','',skill.name);
      const fixed = !correct && corrected(row);
      const status = add(summary,'small',correct?'was-right':fixed?'was-fixed':'was-missed',
        correct?(row.hintUsed?'With hint':'Correct'):fixed?'Corrected':'Missed');
      if (skill.number) add(detail,'small','recap-note','Practice only · Homework unchanged');
      else if (row.scheduled) add(detail,'small','recap-note','Scheduled review');
      const prompt=add(detail,'div','recap-question');
      terms(add(prompt,'p','recap-prompt'),item.prompt);
      options.marks?.mount(prompt,{kind:skill.number?'follow':'practice',id:row.id,index:row.index},{compact:true,label:skill.name});
      if (!correct && !fixed) retry(detail,row,status,options);
      const solution = add(detail,'details','recap-solution');
      add(solution,'summary','','Solution');
      const box = add(solution,'div','worked');
      const unit = item.format==='denary' && item.unit && item.unit!=='denary' ? ' '+item.unit : '';
      add(box,'strong','',item.answer+unit);
      terms(add(box,'p'),item.explanation);
      solution.open = correct || fixed;
      if(correct||fixed)options.offer?.(detail,row.id,row.index);
    });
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
    const dlg = add(document.body,'dialog','recap');
    const header = add(dlg,'div','recap-header');
    add(header,'h2','',date).id = 'recap-title';
    dlg.setAttribute('aria-labelledby','recap-title');
    const done = add(header,'button','small-btn','Done');
    done.type = 'button';
    done.autofocus = true;
    done.onclick = () => dlg.close();
    const body = add(dlg,'div','recap-body');
    if (card && focus==='card') flashcard(body,options);
    if (daily) questions(body,options);
    if (card && focus!=='card') flashcard(body,options);
    if (!daily && !card) add(body,'p','recap-note','No details were saved for this day.');
    dlg.onclose = () => {
      dlg.remove();
      options.closed?.();
      if (from?.isConnected) from.focus({preventScroll:true});
    };
    dlg.showModal();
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
    if (state.chapter===2 || !['','#today'].includes(hash) || state.guide === 'skip' || state.days.length) return null;
    if (state.homework?.draft || state.homework?.versions?.length) return null;
    if (state.reasoning||state.reasoningPending||state.labs||state.studio) return null;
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
    if (!natural(topic) || topic >= 15 || !Array.isArray(unit?.skills) || unit.skills.length !== (topic<6?4:3)) return null;
    const ids = Array.from({length:unit.skills.length},(_,i) => 4*topic+i);
    const passed = state?.passed;
    const remaining = ids.filter(id => !passed || !Object.hasOwn(passed,id) || passed[id] !== true);
    return {topic,name:unit.name,passed:ids.length-remaining.length,total:ids.length,remaining,resume:false,key:'focus'};
  }

  function resumable(session, topics, topic, today, focus) {
    if (!session || session.cards || session.optional || session.title === 'Review' ||
        !natural(session.day) || session.day > today) return false;
    if (focus && session.scheduled?.length) return false;
    const {ids,results,pos,item} = session;
    if (!Array.isArray(ids) || !ids.length || ids.length > 4 || new Set(ids).size !== ids.length ||
        !ids.every(id => natural(id) && Math.floor(id/4) === topic && id%4<topics[topic].skills.length) ||
        !Array.isArray(results) || !results.every(value => typeof value === 'boolean') ||
        !natural(pos) || results.length > ids.length || ![pos,pos+1].includes(results.length)) return false;
    // A standard unit always starts with all its skills. Older optional
    // retries used the same slot with just the missed questions.
    if (!focus && (ids.length !== topics[topic].skills.length || ids.some((id,i) => id !== 4*topic+i))) return false;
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
    const focus = pending(state,topics,today);
    if (focus && unanswered(state.sessions.focus,focus.remaining)) return focus;
    const due = new Set(window.GuestRecall.queue(state,today).filter(r => r.status === 'due').map(r => r.id));
    const candidates = [];
    for (let topic=0; topic<topics.length; topic++) {
      if ((state?.chapter===2)!==(topic>=6)) continue;
      const entry = plan(state,topics,topic);
      if (!entry?.remaining.length) continue;
      const key = 'skills-'+topic;
      const session = state?.sessions?.[key];
      if (resumable(session,topics,topic,today,false) && unanswered(session,entry.remaining)) {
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
        add(content,'span','shelf-preview',item.prompt);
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
      if (!daily || !Array.isArray(log) || log.length!==3 || new Set(log.map(r=>r?.id)).size!==3 ||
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
    return {days,active:days.filter(d=>d.daily||d.card).length,rounds,
      missing:days.filter(d=>d.daily).length-rounds,correct:right.length,solo,helped,
      unknown:right.length-solo-helped,gain};
  }

  function next({state,today,topics,upcoming,daily,card,review,practice}) {
    const first = upcoming?.find(row=>Number.isInteger(row.due));
    if (daily && !state.days.includes(today)) {
      return {label:state.sessions?.daily?.day===today?'Continue daily three':'Start daily three',go:daily};
    }
    if (card) return {label:'Review one flashcard',go:card};
    if (first && review) {
      const when = first.due<=today?'Ready now':first.due===today+1?'Tomorrow':stamp(first.due);
      return {note:when+' · '+first.name,label:'Open Mistakes',go:review};
    }
    // The week includes both chapters. Only the optional practice suggestion
    // follows the learner's current chapter. Keep absolute topic IDs here.
    const start = state.chapter===2 && topics.length>=15 ? 6 : 0;
    const end = start===6 ? 15 : 6;
    const topic = topics.findIndex((t,i)=>i>=start && i<end && t.skills.some((_,j)=>!state.passed?.[i*4+j]));
    const index = topic<0 ? start : topic;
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
      add(score,'strong','','Daily three');
      add(score,'strong','',info.correct+' / '+info.rounds*3+' correct');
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

  function render(host,{q,variant,state,save,marks,terms,add,button,check,close,change,back}){
    const item=window.Warmup.items[q][variant];
    host.replaceChildren();
    const top=add(host,'div','warmup-head');
    add(top,'strong','','Class warm-up');
    button(top,'small-btn',back,close);
    const question=add(host,'article','question');
    const header=add(question,'div','question-kicker');
    add(header,'span','eyebrow',title(q)+' · Ex. '+(variant+1));
    marks.mount(header,{kind:'warmup',id:q,index:variant});
    const prompt=add(question,'h2');
    prompt.id='warmup-title';
    prompt.tabIndex=-1;
    terms(prompt,item.prompt);
    const form=add(question,'form');
    const field=add(form,'label','field');
    const input=add(field,'input');
    input.name='answer';input.autocomplete='off';input.spellcheck=false;
    input.autocapitalize='off';input.placeholder='Your answer';input.maxLength=32;
    input.setAttribute('aria-label','Your answer');
    if(item.format==='binary')input.inputMode='numeric';
    if(item.unit)add(field,'span','',item.unit);
    const error=add(form,'p','error');
    error.setAttribute('role','alert');
    const hint=add(form,'details');
    const tip=add(hint,'summary','','Hint');
    terms(add(hint,'p'),item.hint);
    let helped=false;
    const useHint=()=>{helped=true;tip.textContent='Hint used';};
    tip.onclick=()=>{if(!hint.open)useHint();};
    hint.ontoggle=()=>{if(hint.open)useHint();};
    add(form,'button','primary','Check answer').type='submit';
    const note=add(question,'p','warmup-note','Practice only · No score sent to your teacher.');
    form.onsubmit=e=>{
      e.preventDefault();
      if(!form.isConnected)return;
      let right;
      try{right=check(item,input.value);}
      catch(err){error.textContent=err.message;input.focus();return;}
      const result=record(state,q,variant,right,save);
      const answer=item.format==='binary'?item.answer.match(/..../g).join(' '):
        item.answer+(item.unit==='bytes'?' bytes':'');
      form.remove();note.remove();
      const feedback=add(question,'div','feedback '+(right?'yes':'no'));
      feedback.setAttribute('role','status');
      add(feedback,'strong','',right?(helped?'Correct with a hint':'Correct'):'Answer · '+answer);
      terms(add(feedback,'p'),item.explanation);
      if(result!==null)add(feedback,'small','review-note',
        result?(right?'Corrected in Mistakes':'Saved to Mistakes'):'Practice only · Changes could not be saved.');
      const done=button(question,'primary','Done',close);
      button(question,'exit','Try another example',()=>change((variant+1)%4));
      done.focus({preventScroll:true});
      done.scrollIntoView({block:'nearest'});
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
    add(group,'legend','',question);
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
      const token=add(opt,'span','case-token',mark);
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
    add(details,'p','',item.prompt);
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
      button(host,'primary',source==='mistakes'?'Back to Mistakes':source==='saved'?'Back to Saved':'Back to practice',exit);
    }
  }

  function render(host,options){
    const {state,mode,id,source,exit,marks,terms,day,save}=options;
    const item=get(mode,id),beat=mode==='beat';
    const panel=add(host,'section','lesson case-panel '+mode);
    const top=add(panel,'div','case-bar');
    const back=source==='mistakes'?'Mistakes':source==='saved'?'Saved':'Practice';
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
    const parent=source==='mistakes'?'Mistakes':source==='saved'?'Saved':hub?'Practice':'CS Lab';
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
        add(stage,'h2','case-prompt',item.prompt);
        media.mount(stage,id>1,api)(item.start);
        window.CasePractice.choose(stage,{question:'Your prediction',choices:item.choices,kind:'reasons',cta:'Test my prediction',submit:value=>{
          if(!update(state,id,'predict',value,day(),save))return false;
          draw('compare');return true;
        }});
        add(stage,'p','case-stats','Predictions are ungraded.');
      }else if(step==='compare'){
        compare(stage,id,api,()=>draw('check'));
      }else if(step==='check'){
        add(stage,'h2','case-prompt',question);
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
        add(stage,'p','lab-question',question);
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
      prompt:'What is the unsigned denary value of the hexadecimal byte '+word+'?',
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
      prompt:'Read '+word+' as an 8-bit two’s complement number. What is its denary value?',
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
      prompt:'In ASCII, A has code 65 and a has code 97. Within each case, letters have consecutive codes in alphabetical order. What is the denary code for '+(b?'lowercase ':'uppercase ')+letter+'?',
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
      prompt:`A ${w} × ${h} bitmap has a palette of ${n} colours. Use the fewest bits per pixel that can index the whole palette. How many bytes of packed pixel data are needed?`,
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
      prompt:`A 2-second clip has 1 channel sampled at ${rate} kHz and ${depth} bits per sample. How many kB of packed, uncompressed sample data are needed? Use 1 kB = 1,000 bytes.`,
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
      prompt:`Join ${first} and ${second} into one row with no gap. Run-length encoding uses one byte for the count and one for the symbol. How many bytes does the encoded row use?`,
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
      add(reveal,'p','',item.prompt);add(reveal,'p','',item.why);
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
      prompt.textContent=selected.prompt;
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
          selected=row;prompt.textContent=row.prompt;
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
      'How many extra bytes in $1 KiB over $1 kB?',
      'Compare $1 KiB with $1 kB.\nHow many extra bytes does the KiB amount hold?',
      'Find the difference in bytes for one unit of each kind.\nMultiply that difference by the number of units.'],
    [/^Write denary (\d+) as an unsigned 8-bit binary number\. Include any leading zeros\.$/,
      'Write denary $1 in unsigned 8-bit binary. Keep leading zeros.',
      'Start with denary $1.\nConvert it to unsigned binary.\nUse all 8 bits, including leading zeros.',
      'Start at the largest place value that fits in one byte.\nWork left to right, halving the place value each time.'],
    [/^Convert the binary byte ([01]{8}) to exactly two hexadecimal digits\.$/,
      'Write binary $1 as exactly two hexadecimal digits.',
      'Read this binary byte.\n$1\nWrite two hexadecimal digits, keeping any leading zero.',
      'Split the byte into two equal groups.\nConvert each group to one hex digit, starting on the left.'],
    [/^A display uses 8421 binary coded decimal \(BCD\)\. Encode denary (\d{2}) in 8 bits\.$/,
      'Encode denary $1 in 8 bits using 8421 BCD.',
      'A display shows the denary number $1.\nIt uses 8421 binary coded decimal (BCD).\nWhich 8 bits does it store?',
      'Separate the tens from the units.\nEncode each digit in four bits and put the tens first.'],

    // Signed integers
    [/^Represent denary (-\d+) in 8-bit one's complement\.$/,
      "Use 8-bit one's complement for denary $1.",
      "The denary value is $1.\nUse one's complement.\nWrite the full 8-bit pattern.",
      'Write the positive magnitude as an eight-bit number.\nFlip each bit, including any leading zeros.'],
    [/^Represent denary (-\d+) in 8-bit two's complement\.$/,
      "Use 8-bit two's complement for denary $1.",
      "The denary value is $1.\nUse two's complement.\nWrite the full 8-bit pattern.",
      'Write the positive magnitude in eight bits and flip every bit.\nAdd one, keeping the result to eight bits.'],
    [/^An 8-bit two's complement register holds ([01]{8})\. State its signed denary value\.$/,
      "Read $1 as 8-bit two's complement. Give its signed denary value.",
      "A register holds $1.\nIt uses 8-bit two's complement.\nWhat signed denary value is stored?",
      'Give the leftmost bit a negative weight.\nAdd the positive weights of the other bits that are set.'],
    [/^An 8-bit two's complement adder adds (\+\d+) and (\+\d+) and keeps the low 8 bits\. What signed denary value is stored\?$/,
      "Add $1 and $2 in 8-bit two's complement. Read the low 8 bits as signed denary.",
      "An 8-bit two's complement adder adds $1 and $2.\nKeep only the low 8 bits.\nWhat signed denary value do these bits represent?",
      'Write the sum in binary and keep its rightmost byte.\nRead the leading bit of that byte with a negative weight.'],

    // Character encoding
    [/^Capital ([A-Z]) has ASCII code (\d+) in denary\. Capital letters have consecutive codes in alphabetical order\. Write the 7-bit ASCII code for capital ([A-Z])\.$/,
      'Capital $1 is ASCII $2 in denary. Capitals have consecutive codes in alphabetical order. Give capital $3 in 7-bit ASCII.',
      'The denary ASCII code for capital $1 is $2.\nCapital letters have consecutive codes in alphabetical order.\nFind the code for capital $3.\nWrite the result as a 7-bit binary number.',
      'Count the moves from the first capital letter to the second.\nAdd the moves to the given code, then convert it to binary.'],
    [/^Lowercase a has ASCII code 97 in denary\. Lowercase letters have consecutive codes in alphabetical order\. Which lowercase letter has denary ASCII code (\d+)\?$/,
      'Lowercase a is ASCII 97 in denary. Lowercase codes follow alphabetic order with no gaps. Which lowercase letter has code $1?',
      'Start with lowercase a at denary ASCII code 97.\nLowercase letters have consecutive codes in alphabetical order.\nThe target code is $1 in denary.\nWhich lowercase letter is it?',
      'Subtract the starting code from the target code.\nMove that many letters forward from lowercase a.'],
    [/^A UTF-8 label contains only (\d+) ASCII letters \(1 byte each\) and (\d+) Chinese (characters?) \(3 bytes each\)\. How many bytes does it use\?$/,
      'Find the UTF-8 size in bytes of $1 ASCII letters at 1 byte each and $2 Chinese $3 at 3 bytes each.',
      'A UTF-8 label contains only these characters.\n$1 ASCII letters at 1 byte each\n$2 Chinese $3 at 3 bytes each\nHow many bytes does the label use?',
      'Multiply each group’s character count by its bytes per character.\nAdd the two byte totals.'],
    [/^Pack (\d+) 7-bit ASCII codes together\. Only the last byte may have unused bits\. How many whole bytes are needed\?$/,
      'Pack $1 ASCII codes of 7 bits each. Only the last byte may have unused bits. How many bytes?',
      'There are $1 ASCII codes of 7 bits each.\nPack the codes without gaps. Only the last byte may have unused bits.\nHow many whole bytes are needed?',
      'Find the total bit count before padding.\nDivide by eight and round up if any bits remain.'],

    // Images
    [/^A bitmap uses (\d+) colours\. What is the minimum fixed colour depth\?$/,
      'Find the minimum fixed bit depth for a $1-colour bitmap.',
      'A bitmap has $1 colours.\nEvery pixel uses the same number of bits.\nWhat is the minimum colour depth in bits per pixel?',
      'Start with one bit and double the number of codes for each extra bit.\nStop as soon as every colour has its own code.'],
    [/^A vector file has a header of (\d+) bytes and (\d+) circles\. Each circle stores x, y and radius \((\d+) B each\) and a 3-byte RGB fill\. How many bytes does the file use\?$/,
      'A vector file has a $1-byte header and $2 circles. Each stores x, y and radius ($3 B each) plus a 3-byte RGB fill. Find the total bytes.',
      'The vector file has a $1-byte header and $2 circles.\nFor each circle, x, y and radius each take $3 B.\nEach circle also has a 3-byte RGB fill.\nHow many bytes does the file use?',
      'Add the three number fields and the fill to size one circle.\nMultiply by the circle count and add the header once.'],
    [/^An uncompressed icon is 8 × (\d+) pixels at (\d+) (bits?) per pixel\. The header takes (\d+) bytes\. Find the file size in bytes, assuming no padding\.$/,
      'An uncompressed 8 × $1 icon uses $2 $3 per pixel and a $4-byte header. Find its size in bytes with no padding.',
      'The uncompressed icon has 8 × $1 pixels.\nEach pixel uses $2 $3.\nThe file has a $4-byte header and no padding.\nHow many bytes does the file use?',
      'Multiply the pixel count by the bits per pixel.\nConvert the result to bytes before adding the header.'],
    [/^A file of (\d+) bytes contains only a header of (\d+) bytes and an uncompressed icon measuring 8 × (\d+) pixels\. Find its fixed colour depth, assuming no padding\.$/,
      'A $1-byte file holds only a $2-byte header and an uncompressed 8 × $3 icon. Without padding, how many fixed bits per pixel?',
      'The entire file is $1 bytes.\nIt contains only a $2-byte header and an 8 × $3 pixel icon.\nThere is no compression or padding.\nFind the fixed colour depth in bits per pixel.',
      'Subtract the header and convert the remaining bytes to bits.\nDivide by the total number of pixels.'],

    // Sound
    [/^Each sound sample uses (\d+) bits\. How many amplitude levels are possible\?$/,
      'How many amplitude levels can a $1-bit sound sample represent?',
      'A sound sample records the signal level at one instant.\nEach sample uses $1 bits.\nHow many different amplitude levels can it represent?',
      'Count the possible bit patterns, including all zeros.\nEach pattern represents one amplitude level.'],
    [/^A recorder has two channels, left and right\. It samples each at (\d+) kHz for (\d+) ms\. How many samples are on the left channel\?$/,
      'Two channels are sampled at $1 kHz each for $2 ms. How many samples are on the left channel alone?',
      'A recorder has two channels, left and right.\nIt samples each channel at $1 kHz for $2 ms.\nHow many samples does it record on the left channel?',
      'Express the rate as samples per millisecond on one channel.\nMultiply by the number of milliseconds.'],
    [/^A sound clip lasts (\d+) ms and has two channels\. Each channel is sampled at (\d+) kHz \(\2 samples per ms\) using (\d+) bits per sample\. How many bytes of uncompressed audio are needed for both channels in total\?$/,
      'A $1 ms clip has two channels at $2 kHz each ($2 samples per ms per channel) and $3 bits per sample. How many uncompressed audio bytes in total?',
      'A clip lasts $1 ms and has two channels.\nEach channel is sampled at $2 kHz ($2 samples per ms).\nEach sample takes $3 bits.\nHow many bytes of uncompressed audio do both channels need in total?',
      'Find the sample count for one channel and double it.\nMultiply by bits per sample, then convert the total to bytes.'],
    [/^A recording has one channel and contains (\d+) kB of uncompressed audio at (\d+) kHz and (\d+) bits per sample\. How long is it in seconds\? Use 1 kB = 1000 bytes\.$/,
      'A $1 kB uncompressed clip has one channel at $2 kHz and $3 bits per sample. Find its length in seconds. Use 1 kB = 1000 bytes.',
      'One channel contains $1 kB of uncompressed audio.\nIt uses $2 kHz and $3 bits per sample.\nUse 1 kB = 1000 bytes.\nHow many seconds does the clip last?',
      'Find the number of bytes recorded in one second at this rate.\nDivide the total bytes by the bytes per second.'],
    [/^Encode the row ([BW]+) using run-length encoding\. Each run stores a 1-byte count and a 1-byte colour\. How many bytes are needed\?$/,
      'Encode $1 with RLE. Each run needs 1 byte for count and 1 byte for colour. How many bytes in total?',
      'Read the row from left to right.\n$1\nRun-length encoding stores a 1-byte count and a 1-byte colour per run.\nHow many bytes are needed?',
      'Mark a boundary wherever the colour changes.\nCount the runs and include both fields for every run.'],
    [/^A row has (\d+) identical pixels\. One RLE byte stores a colour and a count from 1 to 15\. What is the minimum size in bytes\?$/,
      'Encode $1 identical pixels. Each RLE byte holds a colour and a count from 1 to 15. Find the fewest bytes.',
      'A row contains $1 identical pixels.\nEach RLE byte stores both colour and count.\nThe count ranges from 1 to 15.\nWhat is the minimum size in bytes?',
      'Fill each run to the maximum count when possible.\nAllow one more byte if any pixels remain.'],
    [/^A word of (\d+) bytes occurs (\d+) times\. Replace each occurrence with a 1-byte code\. Store the word and its code once in a dictionary\. How many bytes are saved\?$/,
      'A $1-byte word appears $2 times. Use a 1-byte code each time. Store the word and code once in a dictionary. How many bytes are saved?',
      'A $1-byte word occurs $2 times.\nReplace every copy with a 1-byte code.\nStore one dictionary entry containing the word and code.\nHow many bytes are saved overall?',
      'Compare the original word copies with their replacement codes.\nDeduct the cost of the single dictionary entry from the saving.'],
    [/^Compression reduces a file from (\d+) bytes to (\d+) bytes\. What percentage of the original size is saved\?$/,
      'A $1-byte file compresses to $2 bytes. What percentage of the original size is saved?',
      'Before compression the file uses $1 bytes.\nAfter compression it uses $2 bytes.\nWhat percentage of the original size was saved?',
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

  // The school host decides whether a private review channel is available.
  // A draft stays in this field until the author explicitly submits it.
  function suggestion(panel,{add,suggest,skill,index},original,getStyle){
    const section=add(panel,'details','remix-suggestion');
    add(section,'summary','','Suggest my own wording');
    const form=add(section,'form','');
    const label=add(form,'label','remix-label');
    add(label,'span','','Rewrite the question for your teacher');
    const input=add(label,'textarea','');
    input.rows=5;
    input.maxLength=360;
    input.autocomplete='off';
    input.spellcheck=false;
    const base=original.prompt.replace(/\s+/g,' ').trim();
    input.value=base;
    const range=add(form,'small','remix-range');
    add(form,'p','remix-note','Include all the facts in the question. Keep the answer unchanged. Leave out names, account codes, links and contact details. Your teacher must approve the wording before your classmates can see it.');
    const status=add(form,'p','remix-status');
    status.setAttribute('role','status');
    const submit=add(form,'button','secondary','Send for teacher review');
    submit.type='submit';
    input.oninput=()=>{
      range.textContent=input.value.length+' / 360';
      status.textContent='';
    };
    input.oninput();
    form.onsubmit=async event=>{
      event.preventDefault();
      if(submit.disabled||!form.isConnected)return;
      const text=input.value;
      if(text.length<12||text.length>360){
        status.textContent='Use 12 to 360 characters.';input.focus();return;
      }
      if(text!==text.trim()||/[\r\n]/.test(text)||!/[a-z]/i.test(text)){
        status.textContent='Use one line with letters and no spaces at either end.';input.focus();return;
      }
      if(text===base){
        status.textContent='Make a change before sending.';input.focus();return;
      }
      const style=getStyle();
      const recipe='2/'+skill+'/'+index+'/'+style;
      if(!window.ClassCloud?.validProposal?.(recipe,text)){
        status.textContent='Check the wording. Remove personal details, account codes and links before sending.';input.focus();return;
      }
      submit.disabled=true;input.readOnly=true;status.textContent='Sending…';
      let sent=false;
      try{sent=await suggest(text,style)===true;}catch{}
      if(!form.isConnected)return;
      if(sent){
        submit.hidden=true;status.classList.add('sent');
        status.textContent='Sent for teacher review.';
      }else{
        submit.disabled=false;input.readOnly=false;
        status.textContent='Could not send your suggestion. Your wording is still here. Try again.';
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
    const picker=add(panel,'div','remix-picker');
    picker.setAttribute('role','group');
    picker.setAttribute('aria-label','Question style');
    let style=api.style===1?1:0;
    const choices=['Concise','Step by step'].map((title,i)=>button(picker,'',title,()=>{
      style=i;render();
    }));
    const revised=add(panel,'section','remix-revised');
    add(revised,'strong','','Your version');
    const text=add(revised,'p','remix-copy');
    text.setAttribute('aria-live','polite');
    const preview=button(panel,'primary','Preview changes',()=>share(style));
    function render(){
      const item=window.StudioRemix.make(topics,skill,index,style);
      choices.forEach((choice,i)=>choice.setAttribute('aria-pressed',style===i));
      terms(text,item?.prompt||'This version is unavailable. Try the other style.');
      preview.disabled=!item?.prompt;
    }
    render();
    add(panel,'p','remix-note','The answer stays the same. The original question stays in the bank.');
    if(typeof suggest==='function')suggestion(panel,api,original,()=>style);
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
    const field=add(form,'label','field');
    const input=add(field,'input','');
    input.setAttribute('aria-label','Your answer');
    input.placeholder='Your answer';
    input.maxLength=32;
    input.autocomplete='off';input.autocapitalize='off';input.spellcheck=false;
    input.setAttribute('autocorrect','off');
    if(original.format==='binary')input.inputMode='numeric';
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
    if(!cloud?.code)return;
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
    const note=add(box,'small','',row.post?'Your teacher sees the rating.':'Saved in your profile.');
    note.setAttribute('role','status');
    async function rate(n){
      if(!log.update(state,'rate',row.id,n,day(),save)){
        note.textContent='Could not save your rating. Please try again.';return;
      }
      levels.select(n);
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
    add(text,'small','',count?count+' created':'Write a challenge');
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
    const panel=add(host,'section','lesson case-panel studio-panel');
    const {mine,plays}=log.list(state);
    const listName=api.returnRound?'Results':source==='mistakes'?'Mistakes':source==='saved'?'Saved':'Practice';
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
      add(copy,'p','','Set the values, design two wrong answers and test your question.');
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
      add(panel,'p','studio-help','To improve a question you answered, use the link below your round rating.');
      if(cloud)group.suggest(panel,state,open);
    }
    function missing(text){
      move();bar(listName,'Question Studio',exit);
      add(panel,'p','studio-preview',text||'This question is unavailable. Check the complete link.');
      button(panel,'primary','Back to '+listName,exit);
    }
    function library(){
      bar('Studio','',base);
      add(panel,'h2','case-prompt','My questions');
      add(panel,'p','studio-help',mine.length+' / '+log.mineLimit+' saved designs');
      if(cloud){
        const queue=add(panel,'details','studio-inbox');
        add(queue,'summary','','Teacher review');
        const status=add(queue,'p','','Checking…');
        cloud.myProposals().then(reviews=>{
          if(!queue.isConnected)return;
          status.textContent=reviews.length?'':'No submissions yet.';
          for(const r of reviews){
            const row=codes.parse(r.recipe);if(!row)continue;
            const cell=add(queue,'div','studio-submission');
            const detail=add(cell,'div','');
            add(detail,'strong','',title(row));
            add(detail,'small','',(r.custom?'Your wording':name(row))+' · '+r.state);
            if(r.state==='approved')button(cell,'small-btn','View',()=>open('#studio/class/'+r.id));
          }
        }).catch(()=>status.textContent='Unable to load reviews. Reopen this page to try again.');
      }
      if(!mine.length)add(panel,'p','studio-preview','Your questions will appear here once you have tested them.');
      for(const id of mine){
        const row=codes.parse(id),b=button(panel,'studio-list-item','',()=>manage(id));
        add(b,'strong','',title(row));add(b,'span','',row.item.prompt);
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
      add(panel,'p','studio-preview',codes.tools[row.kind].make(current.a,current.b).prompt);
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
      add(panel,'p','studio-preview remix-copy',row.item.prompt);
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
    function rewrite(skill,index,style){
      const id='2/'+skill+'/'+index+'/'+style;
      const row=codes.parse(id);
      if(!row)return missing();
      move();
      window.StudioRemixView.edit(panel,{...api,skill,index,style,exit:api.returnRound||base,
        suggest:cloud?async(text,choice)=>{
          const recipe='2/'+skill+'/'+index+'/'+choice;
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
        add(panel,'p','studio-preview remix-copy',item.prompt);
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
        add(panel,'h2','case-prompt',item.prompt);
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
    if(item.format==='binary'&&value.length%4===0)return value.replace(/(.{4})(?=.)/g,'$1 ');
    if(item.format!=='denary'||!item.unit||item.unit==='denary')return value;
    return value+(item.unit==='%'?'':' ')+item.unit;
  }

  // This is an optional, separate question. It never calls the grading,
  // saving or navigation handlers for the original attempt.
  function step(host,q,{add,button},label){
    const wrap=add(host,'details','repair-step');
    const caption=add(wrap,'summary','',label||'Try one quick check');
    const body=add(wrap,'div','repair-inner');
    const prompt=add(body,'p','repair-prompt',q.prompt);
    const choices=add(body,'div','repair-choices');
    choices.setAttribute('role','group');
    choices.setAttribute('aria-label',prompt.textContent);
    const note=add(body,'div','repair-note');
    note.setAttribute('role','status');
    const controls=q.options.map((option,i)=>button(choices,'repair-option',option,()=>{
      if(controls[i].disabled)return;
      const right=i===q.key;
      for(const [j,el] of controls.entries()){
        el.disabled=true;
        if(j===q.key)el.classList.add('is-answer');
        else if(!right)el.classList.add('is-miss');
      }
      caption.textContent='Quick check complete';
      add(note,'strong','',right?'Correct':'Answer · '+q.options[q.key]);
      add(note,'p','',q.why);
      note.tabIndex=-1;
      note.focus({preventScroll:true});
      note.scrollIntoView({block:'nearest'});
    }));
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
        if(i&&i%4===0&&value.length%4===0)word.append(' ');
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
    else add(block,'strong','repair-answer','Correct answer · '+display(item,item.answer));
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
  return Object.freeze({normalise,match,valid,exercise,display,feedback,revisit});
})({"matches":[[{"0":"same_prefix","24":"one_block","4096":"binary_total","4000":"decimal_total"},{"0":"same_prefix","24":"one_block","8192":"binary_total","8000":"decimal_total"},{"0":"same_prefix","24":"one_block","10240":"binary_total","10000":"decimal_total"},{"0":"same_prefix","24":"one_block","2048":"binary_total","2000":"decimal_total"},{"0":"same_prefix","24":"one_block","3072":"binary_total","3000":"decimal_total"},{"0":"same_prefix","1024":"binary_total","1000":"decimal_total"},{"0":"same_prefix","24":"one_block","20480":"binary_total","20000":"decimal_total"},{"0":"same_prefix","24":"one_block","5120":"binary_total","5000":"decimal_total"},{"0":"same_prefix","24":"one_block","6144":"binary_total","6000":"decimal_total"}],[{"00010100":"reverse_byte","01000000":"bcd_for_binary"},{"00011110":"reverse_byte"},{"11011000":"reverse_byte","00100111":"bcd_for_binary"},{"11101010":"reverse_byte","10000111":"bcd_for_binary"},{"01010110":"reverse_byte"},{"10001001":"reverse_byte"},{"11110000":"reverse_byte","00010101":"bcd_for_binary"},{"10110111":"reverse_byte"},{"00100001":"reverse_byte"},{"01010000":"reverse_byte","00010000":"bcd_for_binary"},{"00111101":"reverse_byte"},{"00110000":"reverse_byte","00010010":"bcd_for_binary"},{"11111101":"reverse_byte"},{"11001010":"reverse_byte","10000011":"bcd_for_binary"},{"11100101":"reverse_byte"},{"00010101":"reverse_byte"}],[{"C6":"swapped_nibbles","36":"reversed_hex"},{"A2":"swapped_nibbles","54":"reversed_hex"},{"E5":"swapped_nibbles","7A":"reversed_hex"},{"AE":"swapped_nibbles","57":"reversed_hex"},{"EB":"swapped_nibbles","7D":"reversed_hex"},{"D0":"swapped_nibbles","B0":"reversed_hex"},{"BC":"swapped_nibbles","D3":"reversed_hex"},{"F8":"swapped_nibbles","F1":"reversed_hex"},{"C0":"swapped_nibbles","30":"reversed_hex"},{"C1":"swapped_nibbles","38":"reversed_hex"},{"C8":"swapped_nibbles","31":"reversed_hex"},{"55":"reversed_hex"},{"B0":"swapped_nibbles","D0":"reversed_hex"},{"B6":"swapped_nibbles","D6":"reversed_hex"},{"DF":"swapped_nibbles","BF":"reversed_hex"},{"BD":"swapped_nibbles"}],[{"00010000":"whole_bcd","01100001":"swapped_bcd"},{"01010010":"whole_bcd","00101000":"swapped_bcd"},{"00111011":"whole_bcd","10010101":"swapped_bcd"},{"00010101":"whole_bcd","00010010":"swapped_bcd"},{"01010101":"whole_bcd","01011000":"swapped_bcd"},{"01011011":"whole_bcd","00011001":"swapped_bcd"},{"01011000":"whole_bcd"},{"00010111":"whole_bcd","00110010":"swapped_bcd"},{"00111000":"whole_bcd","01100101":"swapped_bcd"},{"01001110":"whole_bcd","10000111":"swapped_bcd"},{"01001001":"whole_bcd","00110111":"swapped_bcd"},{"00011001":"whole_bcd","01010010":"swapped_bcd"},{"00101000":"whole_bcd","00000100":"swapped_bcd"},{"00010100":"whole_bcd","00000010":"swapped_bcd"},{"00111100":"whole_bcd","00000110":"swapped_bcd"},{}],[{"10011111":"extra_one","11100001":"ones_sign","01100001":"ones_positive"},{"10000100":"extra_one","11111100":"ones_sign","01111100":"ones_positive"},{"10100110":"extra_one","11011010":"ones_sign","01011010":"ones_positive"},{"10111101":"extra_one","11000011":"ones_sign","01000011":"ones_positive"},{"10001000":"extra_one","11111000":"ones_sign","01111000":"ones_positive"},{"11100010":"extra_one","10011110":"ones_sign","00011110":"ones_positive"},{"11011010":"extra_one","10100110":"ones_sign","00100110":"ones_positive"},{"10101111":"extra_one","11010001":"ones_sign","01010001":"ones_positive"},{"11100110":"extra_one","10011010":"ones_sign","00011010":"ones_positive"},{"11111101":"extra_one","10000011":"ones_sign","00000011":"ones_positive"},{"11010111":"extra_one","10101001":"ones_sign","00101001":"ones_positive"},{"11011100":"extra_one","10100100":"ones_sign","00100100":"ones_positive"},{"11110110":"extra_one","10001010":"ones_sign","00001010":"ones_positive"},{"11111100":"extra_one","10000100":"ones_sign","00000100":"ones_positive"},{"11101110":"extra_one","10010010":"ones_sign","00010010":"ones_positive"},{"11111110":"extra_one","10000010":"ones_sign","00000010":"ones_positive"}],[{"11000011":"missing_one","10111100":"sign_magnitude","00111100":"positive_bits"},{"11100111":"missing_one","10011000":"sign_magnitude","00011000":"positive_bits"},{"10110011":"missing_one","11001100":"sign_magnitude","01001100":"positive_bits"},{"11111011":"missing_one","10000100":"sign_magnitude","00000100":"positive_bits"},{"11000101":"missing_one","10111010":"sign_magnitude","00111010":"positive_bits"},{"11101010":"missing_one","10010101":"sign_magnitude","00010101":"positive_bits"},{"11010001":"missing_one","10101110":"sign_magnitude","00101110":"positive_bits"},{"10001110":"missing_one","11110001":"sign_magnitude","01110001":"positive_bits"},{"11110110":"missing_one","10001001":"sign_magnitude","00001001":"positive_bits"},{"11000001":"missing_one","10111110":"sign_magnitude","00111110":"positive_bits"},{"11110011":"missing_one","10001100":"sign_magnitude","00001100":"positive_bits"},{"10000110":"missing_one","11111001":"sign_magnitude","01111001":"positive_bits"},{"10001000":"missing_one","11110111":"sign_magnitude","01110111":"positive_bits"},{"11001010":"missing_one","10110101":"sign_magnitude","00110101":"positive_bits"},{"10010110":"missing_one","11101001":"sign_magnitude","01101001":"positive_bits"},{"10000001":"missing_one","11111110":"sign_magnitude","01111110":"positive_bits"}],[{"216":"unsigned_register","-88":"sign_only","88":"drop_sign"},{"193":"unsigned_register","-65":"sign_only","65":"drop_sign"},{"218":"unsigned_register","-90":"sign_only","90":"drop_sign"},{"153":"unsigned_register","-25":"sign_only","25":"drop_sign"},{"219":"unsigned_register","-91":"sign_only","91":"drop_sign"},{"173":"unsigned_register","-45":"sign_only","45":"drop_sign"},{"162":"unsigned_register","-34":"sign_only","34":"drop_sign"},{"224":"unsigned_register","-96":"sign_only","96":"drop_sign"},{"155":"unsigned_register","-27":"sign_only","27":"drop_sign"},{"183":"unsigned_register","-55":"sign_only","55":"drop_sign"},{"191":"unsigned_register","-63":"sign_only","63":"drop_sign"},{"243":"unsigned_register","-115":"sign_only","115":"drop_sign"},{"130":"unsigned_register","-2":"sign_only","2":"drop_sign"},{"215":"unsigned_register","-87":"sign_only","87":"drop_sign"},{"221":"unsigned_register","-93":"sign_only","93":"drop_sign"},{"190":"unsigned_register","-62":"sign_only","62":"drop_sign"}],[{"208":"unsigned_sum","-80":"sign_only","127":"saturate_sum"},{"128":"unsigned_sum","0":"sign_only","127":"saturate_sum"},{"144":"unsigned_sum","-16":"sign_only","127":"saturate_sum"},{"224":"unsigned_sum","-96":"sign_only","127":"saturate_sum"},{"208":"unsigned_sum","-80":"sign_only","127":"saturate_sum"},{"184":"unsigned_sum","-56":"sign_only","127":"saturate_sum"},{"200":"unsigned_sum","-72":"sign_only","127":"saturate_sum"},{"128":"unsigned_sum","0":"sign_only","127":"saturate_sum"},{"160":"unsigned_sum","-32":"sign_only","127":"saturate_sum"},{"216":"unsigned_sum","-88":"sign_only","127":"saturate_sum"},{"216":"unsigned_sum","-88":"sign_only","127":"saturate_sum"},{"208":"unsigned_sum","-80":"sign_only","127":"saturate_sum"},{"176":"unsigned_sum","-48":"sign_only","127":"saturate_sum"},{"200":"unsigned_sum","-72":"sign_only","127":"saturate_sum"},{"128":"unsigned_sum","0":"sign_only","127":"saturate_sum"},{"136":"unsigned_sum","-8":"sign_only","127":"saturate_sum"}],[{"1001111":"ascii_start","0001010":"ascii_offset","1111001":"ascii_lower"},{"1001001":"ascii_start","0001000":"ascii_offset","1110001":"ascii_lower"},{"1010000":"ascii_start","0001000":"ascii_offset","1111000":"ascii_lower"},{"1000100":"ascii_start","0010110":"ascii_offset","1111010":"ascii_lower"},{"1010011":"ascii_start","0000001":"ascii_offset","1110100":"ascii_lower"},{"1001101":"ascii_start","0000101":"ascii_offset","1110010":"ascii_lower"},{"1010010":"ascii_start","0001000":"ascii_offset","1111010":"ascii_lower"},{"1000100":"ascii_start","0001011":"ascii_offset","1101111":"ascii_lower"},{"1000110":"ascii_start","0000101":"ascii_offset","1101011":"ascii_lower"},{"1000111":"ascii_start","0001010":"ascii_offset","1110001":"ascii_lower"},{"1010001":"ascii_start","0000111":"ascii_offset","1111000":"ascii_lower"},{"1001100":"ascii_start","0001001":"ascii_offset","1110101":"ascii_lower"},{"1000001":"ascii_start","0000010":"ascii_offset","1100011":"ascii_lower"},{"1010011":"ascii_start","0000110":"ascii_offset","1111001":"ascii_lower"},{"1001001":"ascii_start","0001010":"ascii_offset","1110011":"ascii_lower"},{"1001111":"ascii_start","0001001":"ascii_offset","1111000":"ascii_lower"}],[{"D":"ascii_upper","c":"ascii_before"},{"S":"ascii_upper","r":"ascii_before"},{"Q":"ascii_upper","p":"ascii_before"},{"X":"ascii_upper","w":"ascii_before"},{"L":"ascii_upper","k":"ascii_before"},{"H":"ascii_upper","g":"ascii_before"},{"W":"ascii_upper","v":"ascii_before"},{"B":"ascii_upper","a":"ascii_before"},{"G":"ascii_upper","f":"ascii_before"},{"T":"ascii_upper","s":"ascii_before"},{"Y":"ascii_upper","x":"ascii_before"},{"K":"ascii_upper","j":"ascii_before"},{"M":"ascii_upper","l":"ascii_before"},{"Z":"ascii_upper","y":"ascii_before"},{"N":"ascii_upper","m":"ascii_before"},{"C":"ascii_upper","b":"ascii_before"}],[{"7":"count_chars","14":"double_chars","21":"all_triple","9":"only_han","4":"only_ascii"},{"17":"count_chars","34":"double_chars","51":"all_triple","18":"only_han","11":"only_ascii"},{"8":"count_chars","24":"all_triple","12":"only_han","4":"only_ascii"},{"18":"double_chars","27":"all_triple","6":"only_ascii"},{"12":"count_chars","24":"double_chars","36":"all_triple","6":"only_han","10":"only_ascii"},{"10":"count_chars","30":"all_triple","15":"only_han","5":"only_ascii"},{"24":"double_chars","36":"all_triple","8":"only_ascii"},{"13":"count_chars","26":"double_chars","39":"all_triple","3":"only_han","12":"only_ascii"},{"10":"count_chars","20":"double_chars","30":"all_triple","9":"only_han","7":"only_ascii"},{"7":"count_chars","14":"double_chars","21":"all_triple","6":"only_han","5":"only_ascii"},{"17":"count_chars","34":"double_chars","51":"all_triple","15":"only_han","12":"only_ascii"},{"5":"count_chars","10":"double_chars","15":"all_triple","3":"only_han","4":"only_ascii"},{"11":"count_chars","22":"double_chars","33":"all_triple","9":"only_han","8":"only_ascii"},{"9":"count_chars","18":"double_chars","27":"all_triple","3":"only_han","8":"only_ascii"},{"8":"count_chars","16":"double_chars","24":"all_triple","3":"only_han","7":"only_ascii"},{"14":"count_chars","28":"double_chars","42":"all_triple","18":"only_han","8":"only_ascii"}],[{"20":"pack_floor","161":"pack_bits","23":"byte_each"},{"22":"pack_floor","182":"pack_bits","26":"byte_each"},{"26":"pack_floor","210":"pack_bits","30":"byte_each"},{"27":"pack_floor","217":"pack_bits","31":"byte_each"},{"13":"pack_floor","105":"pack_bits","15":"byte_each"},{"16":"pack_floor","133":"pack_bits","19":"byte_each"},{"12":"pack_floor","98":"pack_bits","14":"byte_each"},{"18":"pack_floor","147":"pack_bits","21":"byte_each"},{"24":"pack_floor","196":"pack_bits","28":"byte_each"},{"11":"pack_floor","91":"pack_bits","13":"byte_each"},{"19":"pack_floor","154":"pack_bits","22":"byte_each"},{"8":"pack_floor","70":"pack_bits","10":"byte_each"},{"14":"pack_floor","119":"pack_bits","17":"byte_each"},{"23":"pack_floor","189":"pack_bits","27":"byte_each"},{"7":"pack_floor","63":"pack_bits","9":"byte_each"},{"21":"pack_floor","175":"pack_bits","25":"byte_each"}],[{"17":"colour_count","4":"depth_floor"},{"32":"colour_count","6":"depth_extra"},{"34":"colour_count","5":"depth_floor"},{"93":"colour_count","6":"depth_floor"},{"33":"colour_count","5":"depth_floor"},{"5":"colour_count","2":"depth_floor"},{"128":"colour_count","8":"depth_extra"},{"55":"colour_count","5":"depth_floor"},{"65":"colour_count","6":"depth_floor"},{"64":"colour_count","7":"depth_extra"},{"4":"colour_count","3":"depth_extra"},{"8":"colour_count","4":"depth_extra"},{"13":"colour_count","3":"depth_floor"},{"10":"colour_count","3":"depth_floor"},{"129":"colour_count","7":"depth_floor"},{"23":"colour_count","4":"depth_floor"}],[{"18":"omit_header","33":"omit_fill","90":"repeat_header","6":"one_record"},{"54":"omit_header","52":"omit_fill","150":"repeat_header","9":"one_record"},{"60":"omit_header","72":"omit_fill","156":"repeat_header","15":"one_record"},{"45":"omit_header","54":"omit_fill","165":"repeat_header","9":"one_record"},{"18":"omit_header","17":"omit_fill","42":"repeat_header","6":"one_record"},{"75":"omit_header","84":"omit_fill","195":"repeat_header","15":"one_record"},{"45":"omit_header","68":"omit_fill","141":"repeat_header","15":"one_record"},{"30":"omit_header","23":"omit_fill","70":"repeat_header","6":"one_record"},{"18":"omit_header","20":"omit_fill","34":"repeat_header","9":"one_record"},{"24":"omit_header","44":"omit_fill","152":"repeat_header","6":"one_record"},{"45":"omit_header","62":"omit_fill","205":"repeat_header","9":"one_record"},{"36":"omit_header","50":"omit_fill","228":"repeat_header","6":"one_record"},{"24":"omit_header","36":"omit_fill","120":"repeat_header","6":"one_record"},{"18":"omit_header","41":"omit_fill","114":"repeat_header","6":"one_record"},{"45":"omit_header","60":"omit_fill","117":"repeat_header","15":"one_record"},{"12":"omit_header","38":"omit_fill","76":"repeat_header","6":"one_record"}],[{"6":"omit_header","64":"pixels_bits","48":"bitmap_bits","8":"header_as_bits"},{"14":"omit_header","144":"pixels_bits","112":"bitmap_bits","18":"header_as_bits"},{"14":"omit_header","120":"pixels_bits","112":"bitmap_bits","15":"header_as_bits"},{"2":"omit_header","24":"pixels_bits","16":"bitmap_bits","3":"header_as_bits"},{"8":"omit_header","88":"pixels_bits","64":"bitmap_bits","11":"header_as_bits"},{"32":"omit_header","264":"pixels_bits","256":"bitmap_bits","33":"header_as_bits"},{"5":"omit_header","64":"pixels_bits","40":"bitmap_bits","8":"header_as_bits"},{"6":"omit_header","72":"pixels_bits","48":"bitmap_bits","9":"header_as_bits"},{"56":"omit_header","480":"pixels_bits","448":"bitmap_bits","60":"header_as_bits"},{"20":"omit_header","192":"pixels_bits","160":"bitmap_bits","24":"header_as_bits"},{"40":"omit_header","328":"pixels_bits","320":"bitmap_bits","41":"header_as_bits"},{"64":"omit_header","528":"pixels_bits","512":"bitmap_bits","66":"header_as_bits"},{"4":"omit_header","64":"pixels_bits","32":"bitmap_bits","8":"header_as_bits"},{"16":"omit_header","152":"pixels_bits","128":"bitmap_bits","19":"header_as_bits"},{"64":"omit_header","544":"pixels_bits","512":"bitmap_bits","68":"header_as_bits"},{"64":"omit_header","536":"pixels_bits","512":"bitmap_bits","67":"header_as_bits"}],[{"112":"depth_total","14":"depth_size"},{"1":"depth_bytes","512":"depth_total","64":"depth_size"},{"128":"depth_total","16":"depth_size"},{"3":"depth_bytes","576":"depth_total","72":"depth_size"},{"1":"depth_bytes","192":"depth_total","24":"depth_size"},{"16":"depth_total","2":"depth_size"},{"2":"depth_bytes","256":"depth_total","32":"depth_size"},{"3":"depth_bytes","768":"depth_total","96":"depth_size"},{"112":"depth_total","14":"depth_size"},{"56":"depth_total","7":"depth_size"},{"160":"depth_total","20":"depth_size"},{"112":"depth_total","14":"depth_size"},{"56":"depth_total","7":"depth_size"},{"1":"depth_bytes","320":"depth_total","40":"depth_size"},{"3":"depth_bytes","384":"depth_total","48":"depth_size"},{"128":"depth_total","16":"depth_size"}],[{"15":"highest_code","4":"bits_for_levels"},{"511":"highest_code","9":"bits_for_levels"},{"255":"highest_code","8":"bits_for_levels"},{"1023":"highest_code","10":"bits_for_levels"},{"7":"highest_code","3":"bits_for_levels"},{"31":"highest_code","5":"bits_for_levels"},{"3":"highest_code","2":"bits_for_levels"},{"63":"highest_code","6":"bits_for_levels"},{"127":"highest_code","7":"bits_for_levels"}],[{"240":"both_channels","120000":"sample_scale"},{"144":"both_channels","72000":"sample_scale"},{"128":"both_channels","64000":"sample_scale"},{"160":"both_channels","80000":"sample_scale"},{"96":"both_channels","48000":"sample_scale"},{"100":"both_channels","50000":"sample_scale"},{"72":"both_channels","36000":"sample_scale"},{"40":"both_channels","20000":"sample_scale"},{"200":"both_channels","100000":"sample_scale"},{"400":"both_channels","200000":"sample_scale"},{"120":"both_channels","60000":"sample_scale"},{"160":"both_channels","80000":"sample_scale"},{"96":"both_channels","48000":"sample_scale"},{"320":"both_channels","160000":"sample_scale"},{"48":"both_channels","24000":"sample_scale"},{"160":"both_channels","80000":"sample_scale"}],[{"16":"mono_only","256":"audio_bits"},{"480":"mono_only","7680":"audio_bits","60":"no_depth","120":"divide_twice"},{"80":"mono_only","1280":"audio_bits","10":"no_depth","20":"divide_twice"},{"200":"mono_only","3200":"audio_bits"},{"120":"mono_only","1920":"audio_bits"},{"200":"mono_only","3200":"audio_bits","25":"no_depth","50":"divide_twice"},{"240":"mono_only","3840":"audio_bits"},{"64":"mono_only","1024":"audio_bits","8":"no_depth","16":"divide_twice"},{"40":"mono_only","640":"audio_bits"},{"160":"mono_only","2560":"audio_bits","20":"no_depth","40":"divide_twice"},{"80":"mono_only","1280":"audio_bits"},{"60":"mono_only","960":"audio_bits"},{"24":"mono_only","384":"audio_bits"},{"100":"mono_only","1600":"audio_bits"},{"120":"mono_only","1920":"audio_bits"},{"240":"mono_only","3840":"audio_bits","30":"no_depth","60":"divide_twice"}],[{"56":"duration_bits","7000":"duration_khz"},{"2":"duration_stereo","32":"duration_bits","4000":"duration_khz"},{"4":"duration_stereo","1":"duration_bytes","64":"duration_bits","8000":"duration_khz"},{"24":"duration_bits","3000":"duration_khz"},{"1":"duration_stereo","16":"duration_bits","2000":"duration_khz"},{"40":"duration_bits","5000":"duration_khz"},{"4":"duration_stereo","1":"duration_bytes","64":"duration_bits","8000":"duration_khz"},{"2":"duration_stereo","32":"duration_bits","4000":"duration_khz"},{"56":"duration_bits","7000":"duration_khz"},{"2":"duration_stereo","32":"duration_bits","4000":"duration_khz"},{"1":"duration_stereo","16":"duration_bits","2000":"duration_khz"},{"3":"duration_stereo","48":"duration_bits","6000":"duration_khz"},{"2":"duration_stereo","32":"duration_bits","4000":"duration_khz"},{"4":"duration_stereo","1":"duration_bytes","64":"duration_bits","8000":"duration_khz"},{"24":"duration_bits","3000":"duration_khz"},{"40":"duration_bits","5000":"duration_khz"}],[{"8":"run_count","22":"raw_pixels","44":"separate_pixels","4":"colours_only"},{"7":"run_count","17":"raw_pixels","34":"separate_pixels","4":"colours_only"},{"3":"run_count","8":"raw_pixels","16":"separate_pixels","4":"colours_only"},{"10":"raw_pixels","20":"separate_pixels"},{"3":"run_count","7":"raw_pixels","14":"separate_pixels","4":"colours_only"},{"3":"run_count","10":"raw_pixels","20":"separate_pixels","4":"colours_only"},{"5":"run_count","20":"separate_pixels","4":"colours_only"},{"6":"raw_pixels","12":"separate_pixels"},{"6":"run_count","15":"raw_pixels","30":"separate_pixels","4":"colours_only"},{"3":"run_count","12":"separate_pixels","4":"colours_only"},{"10":"raw_pixels","20":"separate_pixels"},{"3":"run_count","5":"raw_pixels","10":"separate_pixels","4":"colours_only"},{"8":"run_count","21":"raw_pixels","42":"separate_pixels","4":"colours_only"},{"7":"run_count","19":"raw_pixels","38":"separate_pixels","4":"colours_only"},{"6":"run_count","15":"raw_pixels","30":"separate_pixels","4":"colours_only"},{"8":"run_count","17":"raw_pixels","34":"separate_pixels","4":"colours_only"}],[{"4":"run_remainder","74":"run_pixel"},{"3":"run_remainder","59":"run_pixel"},{"6":"run_extra","75":"run_pixel"},{"4":"run_remainder","70":"run_pixel"},{"5":"run_remainder","80":"run_pixel"},{"6":"run_remainder","92":"run_pixel"},{"5":"run_remainder","85":"run_pixel"},{"5":"run_extra","60":"run_pixel"},{"3":"run_remainder","55":"run_pixel"},{"6":"run_remainder","95":"run_pixel"},{"3":"run_remainder","47":"run_pixel"},{"3":"run_remainder","50":"run_pixel"},{"7":"run_extra","90":"run_pixel"},{"6":"run_remainder","104":"run_pixel"},{"1":"run_remainder","16":"run_pixel"},{"5":"run_remainder","77":"run_pixel"}],[{"49":"dict_omitted","41":"dict_no_code","16":"compressed_total","56":"word_total"},{"9":"dict_omitted","5":"dict_no_code","8":"compressed_total","12":"word_total"},{"20":"dict_omitted","14":"dict_no_code","11":"compressed_total","24":"word_total"},{"28":"dict_omitted","20":"dict_no_code","13":"compressed_total","32":"word_total"},{"64":"dict_omitted","55":"dict_no_code","18":"compressed_total","72":"word_total"},{"24":"dict_omitted","19":"dict_no_code","12":"compressed_total","30":"word_total"},{"48":"dict_omitted","39":"dict_no_code","16":"compressed_total","54":"word_total"},{"40":"dict_omitted","34":"dict_no_code","15":"compressed_total","48":"word_total"},{"12":"dict_omitted","7":"dict_no_code","9":"compressed_total","15":"word_total"},{"42":"dict_omitted","34":"dict_no_code","15":"compressed_total","48":"word_total"},{"56":"dict_omitted","47":"dict_no_code","17":"compressed_total","63":"word_total"},{"30":"dict_omitted","24":"dict_no_code","13":"compressed_total","36":"word_total"},{"24":"dict_omitted","15":"dict_no_code","13":"compressed_total","27":"word_total"},{"15":"dict_omitted","11":"dict_no_code","20":"word_total"},{"28":"dict_omitted","23":"dict_no_code","13":"compressed_total","35":"word_total"},{"20":"dict_omitted","15":"dict_no_code","11":"compressed_total","25":"word_total"}],[{"20":"remaining_percent","48":"saved_bytes","400":"changed_base"},{"10":"remaining_percent","72":"saved_bytes","900":"changed_base"},{"75":"remaining_percent","10":"saved_bytes"},{"20":"remaining_percent","160":"saved_bytes","400":"changed_base"},{"90":"remaining_percent","8":"saved_bytes"},{"25":"remaining_percent","15":"saved_bytes","300":"changed_base"},{"40":"remaining_percent","48":"saved_bytes","150":"changed_base"},{"60":"remaining_percent","16":"saved_bytes"},{"40":"remaining_percent","24":"saved_bytes","150":"changed_base"},{"10":"remaining_percent","18":"saved_bytes","900":"changed_base"},{"30":"remaining_percent","56":"saved_bytes"},{"20":"remaining_percent","64":"saved_bytes","400":"changed_base"},{"30":"remaining_percent","28":"saved_bytes"},{"70":"remaining_percent","18":"saved_bytes"},{"40":"remaining_percent","36":"saved_bytes","150":"changed_base"},{"80":"remaining_percent","4":"saved_bytes","25":"changed_base"}]],"guides":{"all_triple":{"title":"Length of ASCII characters","tip":"This total matches three bytes per character. Check the stated length of each ASCII letter.","prompt":"How should you start when UTF-8 characters use different numbers of bytes?","options":["Use the character count as bytes","Group characters by byte length"],"key":1,"why":"Multiply each group size by its stated bytes per character, then add the results."},"ascii_before":{"title":"Count from zero","tip":"Label the offsets from the starting letter. Its own offset is zero.","prompt":"Do uppercase M and lowercase m have the same ASCII code?","options":["No","Yes"],"key":0,"why":"Each case has its own sequence of consecutive codes. The first letter has offset zero."},"ascii_lower":{"title":"Check the target letter","tip":"This code represents a lowercase letter. Check the case of the target letter.","prompt":"Do uppercase M and lowercase m have the same ASCII code?","options":["No","Yes"],"key":0,"why":"Each case has its own sequence of consecutive codes. The first letter has offset zero."},"ascii_offset":{"title":"Offset and character code","tip":"This matches the offset alone. Include the starting character's code.","prompt":"Uppercase ASCII codes increase by one in alphabetical order. How many steps take D to F?","options":["Three","Two"],"key":1,"why":"D to E takes one step and E to F takes another. Add the steps to the starting code before converting to binary."},"ascii_start":{"title":"Count to the target letter","tip":"This represents the given letter. Count the steps to the target.","prompt":"Uppercase ASCII codes increase by one in alphabetical order. How many steps take D to F?","options":["Three","Two"],"key":1,"why":"D to E takes one step and E to F takes another. Add the steps to the starting code before converting to binary."},"ascii_upper":{"title":"Check letter case","tip":"Check the word “lowercase”. Uppercase and lowercase letters have different ASCII codes.","prompt":"Do uppercase M and lowercase m have the same ASCII code?","options":["No","Yes"],"key":0,"why":"Each case has its own sequence of consecutive codes. The first letter has offset zero."},"audio_bits":{"title":"Total bits and bytes","tip":"This matches the total bits for the recording. Check the final unit.","prompt":"How do you convert 24 bits to bytes?","options":["Divide by 8","Multiply by 8"],"key":0,"why":"Each byte contains eight bits. Label the starting and target units before choosing the operation."},"bcd_for_binary":{"title":"Whole number or individual digits?","tip":"This matches encoding each denary digit separately. Check which representation the question requires.","prompt":"Which values get separate four-bit groups when encoding denary 37 in 8421 BCD?","options":["3 and 7","32 and 5"],"key":0,"why":"In 8421 BCD, each decimal digit gets four bits. Ordinary binary uses place values for the whole number."},"binary_total":{"title":"Include the smaller amount","tip":"This matches the larger byte total. Compare it with the smaller total.","prompt":"To find how many more bytes one file uses than another, which quantity do you need?","options":["The difference","The sum"],"key":0,"why":"Convert each full amount to bytes. Subtract the smaller byte total from the larger one."},"bitmap_bits":{"title":"Pixel data and header","tip":"This matches the total pixel bits. Check the units, then include the header.","prompt":"How do you convert 24 bits to bytes?","options":["Divide by 8","Multiply by 8"],"key":0,"why":"Each byte contains eight bits. Label the starting and target units before choosing the operation."},"bits_for_levels":{"title":"Bits and levels","tip":"This matches the bits per sample. Count the codes those bits can represent.","prompt":"How many two-bit binary patterns are there from 00 to 11?","options":["Four","Three"],"key":0,"why":"Include zero. Each extra bit doubles the number of possible values."},"both_channels":{"title":"How many channels?","tip":"This matches the sample count for both channels together. Check which channel the question asks for.","prompt":"A recording has 2 channels, left and right. For the left channel's sample count, do you include the right channel?","options":["Yes","No"],"key":1,"why":"The given rate applies to each channel separately. Multiply one channel's rate by the duration."},"byte_each":{"title":"Where does padding go?","tip":"This total matches one byte per character. Pack the codes without gaps and pad only the last byte.","prompt":"When packing 17 data bits into whole bytes, how can you keep all 17 bits?","options":["Pad the final byte","Discard the remaining bit"],"key":0,"why":"Each byte holds eight bits. Keep the leftover bits in another byte and fill the unused positions at the end."},"changed_base":{"title":"Check the denominator","tip":"Express the bytes saved as a fraction of the original file size, then multiply by 100.","prompt":"To find the percentage saved by compression, what do you divide the bytes saved by?","options":["Original size","Compressed size"],"key":0,"why":"Divide the difference between the original and new sizes by the original size. Multiply by 100."},"colour_count":{"title":"Colour count and bit depth","tip":"Check whether you need the number of colours or the bits needed for each colour.","prompt":"Three bits per pixel allow eight colours. Does a fixed code for nine colours need another bit?","options":["No","Yes"],"key":1,"why":"Choose the smallest bit count that gives enough codes. An exact fit is sufficient."},"colours_only":{"title":"Colours and runs","tip":"When a colour occurs again, check for a different colour in between.","prompt":"In run-length encoding, can the first and last B in BWWB share a run?","options":["Yes","No"],"key":1,"why":"Run-length encoding merges only consecutive identical symbols. Store the length and colour of each run."},"compressed_total":{"title":"Compressed size and saving","tip":"This matches the total compressed size. Check which quantity the question asks for.","prompt":"A compressed file stores its own dictionary and replaces each word with a code. What counts towards file size?","options":["Replacement codes only","Dictionary and all replacement codes"],"key":1,"why":"Store the word and its code in the dictionary, plus one code for each occurrence. Subtract all these bytes from the original size."},"count_chars":{"title":"Characters and bytes","tip":"This matches the character count. Check how many bytes each character type uses.","prompt":"How should you start when UTF-8 characters use different numbers of bytes?","options":["Use the character count as bytes","Group characters by byte length"],"key":1,"why":"Multiply each group size by its stated bytes per character, then add the results."},"decimal_total":{"title":"Compare both quantities","tip":"This matches the decimal byte total. Write both totals before subtracting.","prompt":"To find how many more bytes one file uses than another, which quantity do you need?","options":["The difference","The sum"],"key":0,"why":"Convert each full amount to bytes. Subtract the smaller byte total from the larger one."},"depth_bytes":{"title":"Units per pixel","tip":"This matches bytes per pixel. Check the requested unit.","prompt":"After removing the header, what does multiplying the pixel data size in bytes by 8 give?","options":["Total pixel count","Total bits of pixel data"],"key":1,"why":"Remove the header. Multiply the remaining bytes by eight, then divide by the pixel count (width × height) to find bits per pixel."},"depth_extra":{"title":"Minimum colour depth","tip":"Try one fewer bit and count the available codes. An exact fit covers every colour.","prompt":"Three bits per pixel allow eight colours. Does a fixed code for nine colours need another bit?","options":["No","Yes"],"key":1,"why":"Choose the smallest bit count that gives enough codes. An exact fit is sufficient."},"depth_floor":{"title":"Check the number of codes","tip":"How many colours does your bit depth allow? Check whether this covers them all.","prompt":"Three bits per pixel allow eight colours. Does a fixed code for nine colours need another bit?","options":["No","Yes"],"key":1,"why":"Choose the smallest bit count that gives enough codes. An exact fit is sufficient."},"depth_size":{"title":"File size and colour depth","tip":"This matches the total bytes of pixel data. Find the bits for one pixel.","prompt":"After removing the header, what does multiplying the pixel data size in bytes by 8 give?","options":["Total pixel count","Total bits of pixel data"],"key":1,"why":"Remove the header. Multiply the remaining bytes by eight, then divide by the pixel count (width × height) to find bits per pixel."},"depth_total":{"title":"From the image to one pixel","tip":"This matches the total pixel bits. Use the image width and height to find the pixel count.","prompt":"After removing the header, what does multiplying the pixel data size in bytes by 8 give?","options":["Total pixel count","Total bits of pixel data"],"key":1,"why":"Remove the header. Multiply the remaining bytes by eight, then divide by the pixel count (width × height) to find bits per pixel."},"dict_no_code":{"title":"Check the dictionary entry","tip":"Check that the dictionary stores both the original word and its code.","prompt":"A compressed file stores its own dictionary and replaces each word with a code. What counts towards file size?","options":["Replacement codes only","Dictionary and all replacement codes"],"key":1,"why":"Store the word and its code in the dictionary, plus one code for each occurrence. Subtract all these bytes from the original size."},"dict_omitted":{"title":"Include dictionary storage","tip":"This matches the saving before storing the dictionary. Subtract the size of one dictionary entry from that saving.","prompt":"A compressed file stores its own dictionary and replaces each word with a code. What counts towards file size?","options":["Replacement codes only","Dictionary and all replacement codes"],"key":1,"why":"Store the word and its code in the dictionary, plus one code for each occurrence. Subtract all these bytes from the original size."},"divide_twice":{"title":"Count your conversions","tip":"Label each step. Once a quantity is in bytes, there is no need to divide by eight again.","prompt":"How do you convert 24 bits to bytes?","options":["Divide by 8","Multiply by 8"],"key":0,"why":"Each byte contains eight bits. Label the starting and target units before choosing the operation."},"double_chars":{"title":"Variable-length codes","tip":"This total matches two bytes per character. Use the different lengths given for the two groups.","prompt":"How should you start when UTF-8 characters use different numbers of bytes?","options":["Use the character count as bytes","Group characters by byte length"],"key":1,"why":"Multiply each group size by its stated bytes per character, then add the results."},"drop_sign":{"title":"Include the first bit","tip":"This matches the sum of the low seven bits. Check the weight of the first bit.","prompt":"What is the weight of the most significant bit in four-bit two's complement?","options":["+8","−8"],"key":1,"why":"The most significant bit has a negative weight. Add the positive contributions of the remaining bits."},"duration_bits":{"title":"Convert before dividing","tip":"Label the total size and rate to avoid converting between bits and bytes twice.","prompt":"Which rate lets you divide a size in bytes directly to find the duration?","options":["Bytes per second","Bits per second"],"key":0,"why":"Dividing total bytes by bytes per second gives seconds. You can also convert both quantities to bits."},"duration_bytes":{"title":"Match the units","tip":"Check whether the size is in bytes or bits. Use the same unit for the amount recorded each second.","prompt":"Which rate lets you divide a size in bytes directly to find the duration?","options":["Bytes per second","Bits per second"],"key":0,"why":"Dividing total bytes by bytes per second gives seconds. You can also convert both quantities to bits."},"duration_khz":{"title":"Convert the rate","tip":"Check the time unit. Dividing the sample count by the rate in kHz gives milliseconds.","prompt":"How do you convert 3 kHz to Hz?","options":["Multiply by 1000","Divide by 1000"],"key":0,"why":"The k means one thousand. Express the rate in samples per second before multiplying by seconds."},"duration_stereo":{"title":"Channels and duration","tip":"This matches the duration for two channels at the given rate. Use the stated channel count to find bytes per second.","prompt":"Which rate lets you divide a size in bytes directly to find the duration?","options":["Bytes per second","Bits per second"],"key":0,"why":"Dividing total bytes by bytes per second gives seconds. You can also convert both quantities to bits."},"extra_one":{"title":"When to stop in one's complement","tip":"This pattern matches two's complement. Check which representation is requested.","prompt":"A byte stores +5 as 00000101. How do you change it to −5 in one's complement?","options":["Change only the first bit","Invert every bit"],"key":1,"why":"Invert every bit, including leading zeros. For two's complement, add 1 afterwards."},"header_as_bits":{"title":"Units of the header","tip":"The header size is already in bytes. Divide only the pixel bit count by eight.","prompt":"How often should you count the file header for several objects in one file?","options":["Once per file","Once per object"],"key":0,"why":"Find the total object or pixel data first. Convert to the same units and add the header once."},"highest_code":{"title":"Include zero","tip":"This matches the highest unsigned code. Count all the possible quantisation levels.","prompt":"How many two-bit binary patterns are there from 00 to 11?","options":["Four","Three"],"key":0,"why":"Include zero. Each extra bit doubles the number of possible values."},"missing_one":{"title":"After inverting","tip":"This pattern matches one's complement. Check whether there is one more step.","prompt":"To encode −5 in two's complement, you invert all eight bits of +5. What comes next?","options":["Add 1","Stop"],"key":0,"why":"Inverting gives one's complement. Add 1 to get two's complement. Keep the specified bit width throughout."},"mono_only":{"title":"Count the channels","tip":"This matches the data for 1 channel. Check how many channels the recording stores.","prompt":"A recording has 2 channels. How do you find the total amount of raw audio data?","options":["Use only the left channel","Add both channels"],"key":1,"why":"The rate is per channel. Each channel stores its own samples, so include both sets."},"no_depth":{"title":"Bits per sample","tip":"Multiply the total samples by the bits per sample before converting the bits to bytes.","prompt":"What do you multiply the total sample count by to obtain the total bits?","options":["Sample rate again","Bits per sample"],"key":1,"why":"Multiply the sample count by the bits per sample. Divide by eight if the answer must be in bytes."},"omit_fill":{"title":"Include every property","tip":"Check the fill colour storage in each circle record.","prompt":"Each circle stores its centre, radius and fill colour. What must you count for each circle?","options":["Coordinates only","All properties"],"key":1,"why":"List the bytes for coordinates, radius and fill colour for one circle. Multiply the total by the number of circles."},"omit_header":{"title":"Include the file header","tip":"This matches the data size alone. Check whether the question gives a header.","prompt":"How often should you count the file header for several objects in one file?","options":["Once per file","Once per object"],"key":0,"why":"Find the total object or pixel data first. Convert to the same units and add the header once."},"one_block":{"title":"Check the quantity","tip":"This matches the difference for one unit. Check how many units are given on each side.","prompt":"To find how many more bytes one file uses than another, which quantity do you need?","options":["The difference","The sum"],"key":0,"why":"Convert each full amount to bytes. Subtract the smaller byte total from the larger one."},"one_record":{"title":"From one circle to the file","tip":"This matches the properties of one circle. Include the object count and the header.","prompt":"Each circle stores its centre, radius and fill colour. What must you count for each circle?","options":["Coordinates only","All properties"],"key":1,"why":"List the bytes for coordinates, radius and fill colour for one circle. Multiply the total by the number of circles."},"ones_positive":{"title":"Check the sign","tip":"These bits represent the positive value. Check the minus sign in the question.","prompt":"A byte stores +5 as 00000101. How do you change it to −5 in one's complement?","options":["Change only the first bit","Invert every bit"],"key":1,"why":"Invert every bit, including leading zeros. For two's complement, add 1 afterwards."},"ones_sign":{"title":"Which bits change?","tip":"This pattern differs from the positive value only in the leading bit. Check the one's complement rule.","prompt":"A byte stores +5 as 00000101. How do you change it to −5 in one's complement?","options":["Change only the first bit","Invert every bit"],"key":1,"why":"Invert every bit, including leading zeros. For two's complement, add 1 afterwards."},"only_ascii":{"title":"Include both groups","tip":"This matches the bytes for the ASCII letters alone. Include the Chinese characters too.","prompt":"How should you start when UTF-8 characters use different numbers of bytes?","options":["Use the character count as bytes","Group characters by byte length"],"key":1,"why":"Multiply each group size by its stated bytes per character, then add the results."},"only_han":{"title":"Include both groups","tip":"This matches the bytes for the Chinese characters alone. Include the ASCII letters too.","prompt":"How should you start when UTF-8 characters use different numbers of bytes?","options":["Use the character count as bytes","Group characters by byte length"],"key":1,"why":"Multiply each group size by its stated bytes per character, then add the results."},"pack_bits":{"title":"From bits to whole bytes","tip":"This matches the total bits before packing. Check the units and any partial final byte.","prompt":"How do you convert 24 bits to bytes?","options":["Divide by 8","Multiply by 8"],"key":0,"why":"Each byte contains eight bits. Label the starting and target units before choosing the operation."},"pack_floor":{"title":"Count leftover bits","tip":"This matches the number of completely filled bytes. Check whether any bits remain at the end.","prompt":"When packing 17 data bits into whole bytes, how can you keep all 17 bits?","options":["Pad the final byte","Discard the remaining bit"],"key":0,"why":"Each byte holds eight bits. Keep the leftover bits in another byte and fill the unused positions at the end."},"pixels_bits":{"title":"Use matching units","tip":"Check whether your pixel data is still in bits. The header is already in bytes.","prompt":"How do you convert 24 bits to bytes?","options":["Divide by 8","Multiply by 8"],"key":0,"why":"Each byte contains eight bits. Label the starting and target units before choosing the operation."},"positive_bits":{"title":"Check the sign","tip":"These bits match the positive value. Check the number you need to represent.","prompt":"To encode −5 in two's complement, you invert all eight bits of +5. What comes next?","options":["Add 1","Stop"],"key":0,"why":"Inverting gives one's complement. Add 1 to get two's complement. Keep the specified bit width throughout."},"raw_pixels":{"title":"Original and encoded length","tip":"This matches the original pixel count. Which consecutive pixels can you combine?","prompt":"In run-length encoding, can the first and last B in BWWB share a run?","options":["Yes","No"],"key":1,"why":"Run-length encoding merges only consecutive identical symbols. Store the length and colour of each run."},"remaining_percent":{"title":"Remaining and saved percentages","tip":"This matches the percentage remaining. Check what “saved” means here.","prompt":"To find the percentage saved by compression, what do you divide the bytes saved by?","options":["Original size","Compressed size"],"key":0,"why":"Divide the difference between the original and new sizes by the original size. Multiply by 100."},"repeat_header":{"title":"Count the header once","tip":"The header belongs to the file. Multiply only the size of one circle record by the number of circles.","prompt":"How often should you count the file header for several objects in one file?","options":["Once per file","Once per object"],"key":0,"why":"Find the total object or pixel data first. Convert to the same units and add the header once."},"reverse_byte":{"title":"Check bit order","tip":"The units bit belongs on the right. If you divide repeatedly by two, write each new remainder to the left.","prompt":"When converting denary to binary by repeated division by two, where does the first remainder go?","options":["Left end","Right end"],"key":1,"why":"The first remainder gives the units bit. Write subsequent remainders to its left."},"reversed_hex":{"title":"Read the bits in order","tip":"Group every four bits from left to right, keeping the original order.","prompt":"Split a byte into two groups of four bits. Where does the left group go in the hex answer?","options":["Left","Right"],"key":0,"why":"Each four-bit group gives one hexadecimal digit. Keep the groups in order and use weights 8, 4, 2 and 1 in each."},"run_count":{"title":"Runs and bytes","tip":"This matches the number of runs. What information must each run store?","prompt":"In run-length encoding, can the first and last B in BWWB share a run?","options":["Yes","No"],"key":1,"why":"Run-length encoding merges only consecutive identical symbols. Store the length and colour of each run."},"run_extra":{"title":"Check an exact fit","tip":"Group by the maximum run length. Check whether any pixels remain.","prompt":"A run holds at most ten pixels. What is the minimum number of runs for twenty identical pixels?","options":["Two","Three"],"key":0,"why":"Use the longest possible runs. Add a run only if pixels remain."},"run_pixel":{"title":"Pixels and runs","tip":"Group adjacent matching pixels into runs up to the stated maximum length.","prompt":"A run holds at most ten pixels. What is the minimum number of runs for twenty identical pixels?","options":["Two","Three"],"key":0,"why":"Use the longest possible runs. Add a run only if pixels remain."},"run_remainder":{"title":"Is there a partial run?","tip":"Check whether pixels left after integer division still need storage.","prompt":"A run holds at most ten pixels. What is the minimum number of runs for twenty identical pixels?","options":["Two","Three"],"key":0,"why":"Use the longest possible runs. Add a run only if pixels remain."},"same_prefix":{"title":"Binary and decimal prefixes","tip":"The i marks a binary prefix. Compare the byte counts for one unit of each kind.","prompt":"Which unit contains 1,024 bytes?","options":["kB","KiB"],"key":1,"why":"One KiB is 1,024 bytes and one kB is 1,000 bytes. For MiB and MB, apply the corresponding factor twice."},"sample_scale":{"title":"Milliseconds and seconds","tip":"A rate in samples per second needs a duration in seconds. Divide milliseconds by 1,000 to get seconds.","prompt":"To multiply a rate in samples per second by a duration directly, which unit should the duration use?","options":["Seconds","Milliseconds"],"key":0,"why":"Use seconds with samples per second. A rate of 1 kHz also means one sample per millisecond, so kHz works directly with ms."},"saturate_sum":{"title":"Outside the range","tip":"This value is the largest positive result that fits. The adder keeps the rightmost 8 bits of the actual sum.","prompt":"A four-bit two's complement adder stores 1000 after adding +7 and +1. What did it keep?","options":["Low-order bits","Maximum possible value"],"key":0,"why":"Read the rightmost bits at the stated width. For example, in four-bit two's complement, 1000 represents −8 and 0111 is the maximum, +7."},"saved_bytes":{"title":"Bytes and percentages","tip":"This matches the bytes saved. Check the required unit.","prompt":"To find the percentage saved by compression, what do you divide the bytes saved by?","options":["Original size","Compressed size"],"key":0,"why":"Divide the difference between the original and new sizes by the original size. Multiply by 100."},"separate_pixels":{"title":"Find adjacent matches","tip":"This size matches one run per pixel. Combine adjacent pixels of the same colour.","prompt":"In run-length encoding, can the first and last B in BWWB share a run?","options":["Yes","No"],"key":1,"why":"Run-length encoding merges only consecutive identical symbols. Store the length and colour of each run."},"sign_magnitude":{"title":"What does the sign bit mean?","tip":"This matches sign and magnitude. Check the required representation.","prompt":"To encode −5 in two's complement, you invert all eight bits of +5. What comes next?","options":["Add 1","Stop"],"key":0,"why":"Inverting gives one's complement. Add 1 to get two's complement. Keep the specified bit width throughout."},"sign_only":{"title":"Reading a negative number","tip":"This value matches a sign-and-magnitude reading. In two's complement, the leading bit has a negative weight.","prompt":"What is the weight of the most significant bit in four-bit two's complement?","options":["+8","−8"],"key":1,"why":"The most significant bit has a negative weight. Add the positive contributions of the remaining bits."},"swapped_bcd":{"title":"Align tens and units","tip":"Find the four bits for the tens digit. Give the units digit a full group too.","prompt":"Which values get separate four-bit groups when encoding denary 37 in 8421 BCD?","options":["3 and 7","32 and 5"],"key":0,"why":"In 8421 BCD, each decimal digit gets four bits. Ordinary binary uses place values for the whole number."},"swapped_nibbles":{"title":"Keep the groups in order","tip":"The first four bits give the left hex digit. Keep that digit even when it is zero.","prompt":"Split a byte into two groups of four bits. Where does the left group go in the hex answer?","options":["Left","Right"],"key":0,"why":"Each four-bit group gives one hexadecimal digit. Keep the groups in order and use weights 8, 4, 2 and 1 in each."},"unsigned_register":{"title":"Weight of the leading bit","tip":"This matches the unsigned value. Label each bit with its two's complement weight.","prompt":"What is the weight of the most significant bit in four-bit two's complement?","options":["+8","−8"],"key":1,"why":"The most significant bit has a negative weight. Add the positive contributions of the remaining bits."},"unsigned_sum":{"title":"Sum and stored value","tip":"This matches the mathematical sum. Read the stored bits at the stated width.","prompt":"A four-bit two's complement adder stores 1000 after adding +7 and +1. What did it keep?","options":["Low-order bits","Maximum possible value"],"key":0,"why":"Read the rightmost bits at the stated width. For example, in four-bit two's complement, 1000 represents −8 and 0111 is the maximum, +7."},"whole_bcd":{"title":"One BCD group per digit","tip":"This matches the whole number in ordinary binary. Check the BCD requirement.","prompt":"Which values get separate four-bit groups when encoding denary 37 in 8421 BCD?","options":["3 and 7","32 and 5"],"key":0,"why":"In 8421 BCD, each decimal digit gets four bits. Ordinary binary uses place values for the whole number."},"word_total":{"title":"Find the net saving","tip":"This matches the original size. Include the space used after compression.","prompt":"A compressed file stores its own dictionary and replaces each word with a code. What counts towards file size?","options":["Replacement codes only","Dictionary and all replacement codes"],"key":1,"why":"Store the word and its code in the dictionary, plus one code for each occurrence. Subtract all these bytes from the original size."}}});
