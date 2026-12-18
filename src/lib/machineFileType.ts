export const types:Record<string,string>={
  jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',heic:'image/heic',gif:'image/gif',
  mp4:'video/mp4',webm:'video/webm',mov:'video/quicktime',m4v:'video/mp4',
  pdf:'application/pdf',txt:'text/plain',csv:'text/csv',doc:'application/msword',
  docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',xls:'application/vnd.ms-excel',
};
export function fileType(name:string){
  const suffix=name.split('.').pop()?.toLowerCase()||'';
  return Object.prototype.hasOwnProperty.call(types,suffix)?types[suffix]:undefined;
}
