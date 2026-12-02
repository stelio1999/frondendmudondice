export const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export const truncateText = (text: string, maxLength: number = 200) => {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength) + '...';
};
