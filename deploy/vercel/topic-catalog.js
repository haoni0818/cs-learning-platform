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
