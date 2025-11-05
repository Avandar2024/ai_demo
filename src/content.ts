// 存储当前高亮状态
let isHighlighting = false;
let highlightedElements: HTMLElement[] = [];

// 可点击元素的选择器
const clickableSelectors = [
  'a',
  'button',
  'input[type="button"]',
  'input[type="submit"]',
  'input[type="reset"]',
  '[role="button"]',
  '[onclick]',
  '[tabindex]:not([tabindex="-1"])',
  'select',
  'textarea',
  '[contenteditable="true"]'
];

// 检查元素是否有实际内容
function hasVisibleContent(element: HTMLElement): boolean {
  const style = window.getComputedStyle(element);
  const rect = element.getBoundingClientRect();
  
  // 检查元素是否可见
  if (style.display === 'none' || 
      style.visibility === 'hidden' || 
      parseFloat(style.opacity) < 0.1) {
    return false;
  }
  
  // 检查元素尺寸（太小认为无效）
  const minSize = 10;
  if (rect.width < minSize || rect.height < minSize) {
    return false;
  }
  
  // 检查是否有文本内容（去除空白字符）
  const textContent = element.textContent?.trim() || '';
  if (textContent.length > 0) {
    return true;
  }
  
  // 检查是否有有意义的子元素（图片、输入框等）
  const hasImage = element.querySelector('img') !== null;
  const hasInput = element.querySelector('input, textarea, select') !== null;
  const hasSvg = element.querySelector('svg') !== null;
  const hasCanvas = element.querySelector('canvas') !== null;
  
  if (hasImage || hasInput || hasSvg || hasCanvas) {
    return true;
  }
  
  // 检查是否有背景图片
  const bgImage = style.backgroundImage;
  if (bgImage && bgImage !== 'none' && bgImage !== 'initial') {
    return true;
  }
  
  // 检查是否有边框（可能是有意义的装饰元素）
  const hasBorder = parseFloat(style.borderWidth) > 0;
  if (hasBorder && rect.width > 20 && rect.height > 20) {
    return true;
  }
  
  return false;
}

// 检查元素是否可点击
function isClickable(element: HTMLElement): boolean {
  // 检查是否匹配选择器
  if (clickableSelectors.some(selector => element.matches(selector))) {
    // 即使是匹配的元素，也要检查是否有实际内容
    return hasVisibleContent(element);
  }

  // 检查是否有点击事件监听器
  if (element.onclick !== null) {
    return hasVisibleContent(element);
  }

  // 检查是否有cursor: pointer样式
  const style = window.getComputedStyle(element);
  if (style.cursor === 'pointer') {
    return hasVisibleContent(element);
  }

  return false;
}

// 检查元素是否在视口内可见
function isInViewport(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect();
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
  const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
  
  // 元素至少有一部分在视口内
  return (
    rect.top < viewportHeight &&
    rect.bottom > 0 &&
    rect.left < viewportWidth &&
    rect.right > 0
  );
}

// 检查元素是否被其他元素完全覆盖
function isElementOverlapped(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  
  // 检查中心点是否有其他元素
  const elementAtPoint = document.elementFromPoint(centerX, centerY);
  if (!elementAtPoint) {
    return false;
  }
  
  // 如果中心点的元素是当前元素或其子元素，则认为可见
  return !element.contains(elementAtPoint) && elementAtPoint !== element;
}

// 查找所有可点击元素
function findClickableElements(): HTMLElement[] {
  const allElements = document.querySelectorAll('*');
  const clickableElements: HTMLElement[] = [];
  const processedElements = new Set<HTMLElement>();

  allElements.forEach((element) => {
    if (!(element instanceof HTMLElement)) {
      return;
    }
    
    // 跳过已经处理过的元素
    if (processedElements.has(element)) {
      return;
    }
    
    // 检查是否可点击
    if (isClickable(element)) {
      // 检查是否在视口内
      if (!isInViewport(element)) {
        return;
      }
      
      // 检查是否被完全覆盖（但允许部分覆盖）
      if (isElementOverlapped(element)) {
        // 检查元素是否真的被覆盖，还是只是层级关系
        const style = window.getComputedStyle(element);
        const zIndex = parseInt(style.zIndex) || 0;
        if (zIndex < 0) {
          return; // 负z-index可能被覆盖
        }
      }
      
      clickableElements.push(element);
      processedElements.add(element);
      
      // 标记所有父元素为已处理，避免重复
      let parent = element.parentElement;
      while (parent) {
        processedElements.add(parent);
        parent = parent.parentElement;
      }
    }
  });

  return clickableElements;
}

// 添加红框标记和序号
function highlightElements(elements: HTMLElement[]): void {
  // 暂时注释掉：添加红框和数字标签的逻辑
  /*
  elements.forEach((element, index) => {
    const originalOutline = element.style.outline;
    const originalOutlineOffset = element.style.outlineOffset;
    const originalZIndex = element.style.zIndex;
    const originalPosition = element.style.position;

    element.style.outline = '3px solid red';
    element.style.outlineOffset = '2px';
    element.style.zIndex = '999999';
    
    // 确保元素有定位上下文，以便序号标签可以相对定位
    if (element.style.position === '' || element.style.position === 'static') {
      element.style.position = 'relative';
    }

    // 创建序号标签
    const label = document.createElement('div');
    label.textContent = String(index + 1);
    label.style.cssText = `
      position: absolute;
      top: -12px;
      left: -12px;
      background-color: red;
      color: white;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      font-weight: bold;
      z-index: 1000000;
      pointer-events: none;
      font-family: Arial, sans-serif;
      box-shadow: 0 2px 4px rgba(0,0,0,0.3);
    `;
    
    // 将标签添加到元素中
    element.appendChild(label);

    // 存储原始样式和标签引用以便恢复
    (element as any).__originalOutline = originalOutline;
    (element as any).__originalOutlineOffset = originalOutlineOffset;
    (element as any).__originalZIndex = originalZIndex;
    (element as any).__originalPosition = originalPosition;
    (element as any).__labelElement = label;
  });
  */
}

// 移除红框标记和序号
function removeHighlighting(elements: HTMLElement[]): void {
  // 暂时注释掉：移除红框和数字标签的逻辑
  /*
  elements.forEach((element) => {
    if ((element as any).__originalOutline !== undefined) {
      element.style.outline = (element as any).__originalOutline;
      element.style.outlineOffset = (element as any).__originalOutlineOffset;
      element.style.zIndex = (element as any).__originalZIndex;
      element.style.position = (element as any).__originalPosition;
      
      // 移除序号标签
      const label = (element as any).__labelElement;
      if (label && label.parentNode) {
        label.parentNode.removeChild(label);
      }
      
      delete (element as any).__originalOutline;
      delete (element as any).__originalOutlineOffset;
      delete (element as any).__originalZIndex;
      delete (element as any).__originalPosition;
      delete (element as any).__labelElement;
    }
  });
  */
}

// 切换高亮状态
function toggleHighlight(): void {
  if (isHighlighting) {
    // 暂时注释掉：移除高亮
    // removeHighlighting(highlightedElements);
    highlightedElements = [];
    isHighlighting = false;
  } else {
    // 添加高亮（只查找元素，不添加标记）
    highlightedElements = findClickableElements();
    // 暂时注释掉：添加红框标记
    // highlightElements(highlightedElements);
    isHighlighting = true;
    console.log(`找到 ${highlightedElements.length} 个可点击元素`);
  }
}

// 获取所有被标记元素的位置信息（相对于视口）
function getHighlightedElementsBounds(): Array<{ x: number; y: number; width: number; height: number; number: number }> {
  const bounds: Array<{ x: number; y: number; width: number; height: number; number: number }> = [];
  
  highlightedElements.forEach((element, index) => {
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    
    // 截图API只截取可见视口，所以使用getBoundingClientRect()返回的视口坐标
    // 只包含完全或部分可见的元素
    const minSize = 10;
    if (rect.width >= minSize && rect.height >= minSize &&
        style.display !== 'none' && 
        style.visibility !== 'hidden' &&
        parseFloat(style.opacity) >= 0.1) {
      
      // 确保元素在视口内（至少部分可见）
      const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
      const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
      
      if (rect.top < viewportHeight && rect.bottom > 0 &&
          rect.left < viewportWidth && rect.right > 0) {
        bounds.push({
          x: Math.round(rect.left),
          y: Math.round(rect.top),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          number: index + 1
        });
      }
    }
  });
  
  return bounds;
}

// 监听来自popup的消息
chrome.runtime.onMessage.addListener((
  message: { action: string },
  sender: chrome.runtime.MessageSender,
  sendResponse: (response?: any) => void
) => {
  if (message.action === 'toggleHighlight') {
    toggleHighlight();
    sendResponse({ success: true });
  } else if (message.action === 'getElementBounds') {
    // 返回所有被标记元素的位置信息
    const bounds = getHighlightedElementsBounds();
    sendResponse({ bounds, success: true });
  }
  return true;
});

