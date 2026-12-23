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
