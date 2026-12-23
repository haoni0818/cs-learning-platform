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
