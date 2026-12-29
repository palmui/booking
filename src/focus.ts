/** Preserve focus transferred by a caller while a component updates its DOM. */
export function canRecoverFocus(root:HTMLElement,previous:Element):boolean{
 const {body,documentElement}=root.ownerDocument;
 let tree=root.getRootNode() as Document|ShadowRoot;
 let expected:Element|null=previous;
 for(;;){
   const active=tree.activeElement;
   if(active&&active!==expected&&active!==body&&active!==documentElement)return false;
   if(!('host' in tree))return true;
   const host=tree.host;
   expected=active&&active===expected?host:null;
   tree=host.getRootNode() as Document|ShadowRoot;
 }
}
