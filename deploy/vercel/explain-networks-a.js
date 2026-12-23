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
