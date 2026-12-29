import {EditorView} from '@codemirror/view';
import {HighlightStyle,syntaxHighlighting} from '@codemirror/language';
import {tags} from '@lezer/highlight';

// Keep documentation beside the list when space permits. On phones put
// it outside the entire list so the explanation never covers a touch target.
export function positionInfo(view,list,option,info,space){
  const width=Math.min(300,space.right-space.left-20);
  const right=space.right-list.right,left=list.left-space.left;
  if(Math.max(left,right)>=width+8){
    const top=Math.max(space.top+4,Math.min(option.top,space.bottom-info.height-4))-list.top;
    return {style:(right>=width+8?'left':'right')+':calc(100% + 6px);top:'+top+'px;width:'+width+'px'};
  }
  const x=Math.max(space.left+8,Math.min(list.left,space.right-width-8))-list.left;
  const above=space.bottom-list.bottom<list.top-space.top;
  const room=above?list.top-space.top:space.bottom-list.bottom;
  return {style:'left:'+x+'px;width:'+width+'px;max-height:'+Math.max(0,room-15)+'px;'+
    (above?'bottom':'top')+':calc(100% + 5px)'};
}

export const theme=[
  EditorView.theme({
    '&':{height:'100%',backgroundColor:'#132e35',color:'#eef6ed',font:'15px/1.55 Consolas, "SFMono-Regular", monospace'},
    '&.cm-focused':{outline:'none'},
    '.cm-scroller':{fontFamily:'inherit',lineHeight:'1.55',overflow:'auto',overscrollBehavior:'contain',scrollbarWidth:'thin',scrollbarColor:'#72928b #132e35'},
    '.cm-content':{padding:'14px 0',caretColor:'#a8ffda',fontVariantLigatures:'none'},
    '.cm-line':{padding:'0 10px'},
    '.cm-gutters':{color:'#85aaa6',background:'#132e35',borderRight:'1px solid #29474e'},
    '.cm-lineNumbers .cm-gutterElement':{minWidth:'35px',padding:'0 9px'},
    '.cm-activeLine,.cm-activeLineGutter':{backgroundColor:'#1d4148'},
    '.cm-cursor,.cm-dropCursor':{borderLeftColor:'#a8ffda'},
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection':{backgroundColor:'#365c68'},
    '.cm-tooltip':{border:'1px solid #486572',borderRadius:'10px',background:'#1b373f',color:'#f1f9f5',
      font:'14px/1.5 system-ui, sans-serif',boxShadow:'0 8px 22px #08191e36',maxWidth:'min(340px,90vw)'},
    '.cm-tooltip.cm-tooltip-autocomplete > ul':{fontFamily:'Consolas, monospace',fontSize:'15px',minWidth:'min(200px,72vw)',maxWidth:'min(310px,86vw)',maxHeight:'min(225px,30vh)',padding:'4px',boxSizing:'border-box',scrollbarWidth:'thin',scrollbarColor:'#72928b transparent'},
    '.cm-tooltip.cm-tooltip-autocomplete > ul > li':{padding:'6px 10px',lineHeight:'1.5',borderRadius:'6px'},
    '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]':{background:'#a0efd4',color:'#103731'},
    '.cm-tooltip.cm-completionInfo':{whiteSpace:'pre-wrap',overflowWrap:'anywhere',maxWidth:'min(300px,94vw)',maxHeight:'min(195px,28vh)',padding:'11px 13px',overflow:'auto',scrollbarWidth:'thin'},
    '.cm-completionInfo code':{display:'block',font:'bold 14px/1.5 Consolas, monospace',color:'#a0efd4'},
    '.cm-completionInfo code + div':{marginTop:'6px'},
    '.cm-diagnostic':{padding:'7px 10px',minWidth:'0',whiteSpace:'pre-wrap',overflowWrap:'anywhere'},
    '.cm-tooltip-lint':{maxHeight:'32vh',overflow:'auto'},
    '.cm-signature':{padding:'6px 9px'},
    '.cm-placeholder':{color:'#acbfbe'},
    '@media(max-width:640px), (pointer:coarse)':{
      '&':{fontSize:'16px'},'.cm-tooltip.cm-tooltip-autocomplete > ul > li':{padding:'10px 11px'},
      '.cm-lineNumbers .cm-gutterElement':{minWidth:'25px',padding:'0 6px'}
    }
  },{dark:true}),
  syntaxHighlighting(HighlightStyle.define([
    {tag:tags.comment,color:'#9fb8b9'},
    {tag:[tags.keyword,tags.operatorKeyword],color:'#ffacaa'},
    {tag:[tags.string,tags.special(tags.string)],color:'#c1ec98'},
    {tag:[tags.number,tags.bool,tags.className],color:'#ffda91'},
    {tag:[tags.function(tags.variableName),tags.function(tags.propertyName),tags.standard(tags.variableName)],color:'#8be6f0'},
    {tag:tags.self,color:'#c9c1ff'}
  ]))
];
