export function lowerBound(a,target){
  let left=0,right=a.length;
  while(left<right){
    const mid=left+Math.floor((right-left)/2);
    if(a[mid]<target)left=mid+1;else right=mid;
  }
  return left;
}
export function prefixSums(a){
  const result=[0];for(const value of a)result.push(result.at(-1)+value);return result;
}
export function rangeSum(prefix,left,right){
  if(!Number.isInteger(left)||!Number.isInteger(right)||left<0||left>right||right>=prefix.length)throw Error('Invalid range');
  return prefix[right]-prefix[left];
}
export function nextGreater(a){
  const result=Array(a.length).fill(null),stack=[];
  for(let i=0;i<a.length;i++){
    while(stack.length&&a[stack.at(-1)]<a[i])result[stack.pop()]=a[i];
    stack.push(i);
  }
  return result;
}
export function connected(graph,start,goal){
  if(!graph.has(start)||!graph.has(goal))return false;
  const queue=[start],seen=new Set(queue);
  for(let i=0;i<queue.length;i++){
    const node=queue[i];if(node===goal)return true;
    for(const next of graph.get(node))if(graph.has(next)&&!seen.has(next)){seen.add(next);queue.push(next);}
  }
  return false;
}
