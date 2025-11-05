// 图像处理相关函数
interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
  number: number;
}

// 切割图像
function cropImage(dataUrl: string, boxes: BoundingBox[]): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Failed to get canvas context'));
        return;
      }
      
      const croppedImages: string[] = [];
      
      boxes.forEach((box) => {
        canvas.width = box.width;
        canvas.height = box.height;
        ctx.drawImage(
          img,
          box.x, box.y, box.width, box.height,
          0, 0, box.width, box.height
        );
        croppedImages.push(canvas.toDataURL('image/png'));
      });
      
      resolve(croppedImages);
    };
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = dataUrl;
  });
}

// 处理截图（使用从DOM获取的元素位置）
async function processScreenshot(dataUrl: string, boxes: BoundingBox[]): Promise<{ boxes: BoundingBox[], croppedImages: string[] }> {
  // 按位置排序（从上到下，从左到右）
  boxes.sort((a, b) => {
    if (Math.abs(a.y - b.y) < 20) {
      return a.x - b.x;
    }
    return a.y - b.y;
  });
  
  // 切割图像
  const croppedImages = await cropImage(dataUrl, boxes);
  
  return { boxes, croppedImages };
}

document.addEventListener('DOMContentLoaded', () => {
  const startBtn = document.getElementById('startBtn') as HTMLButtonElement;
  
  if (!startBtn) return;

  startBtn.addEventListener('click', async () => {
    try {
      // 获取当前活动标签页
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      if (!tab.id) {
        console.error('无法获取标签页ID');
        return;
      }

      // 向content script发送消息，标记元素
      await chrome.tabs.sendMessage(tab.id, { action: 'toggleHighlight' });
      
      // 暂时注释掉：等待标记渲染完成（因为不再添加标记，所以不需要等待）
      // await new Promise(resolve => setTimeout(resolve, 300));
      
      // 获取被标记元素的位置信息
      const response = await chrome.tabs.sendMessage(tab.id, { action: 'getElementBounds' });
      if (!response || !response.success || !response.bounds || response.bounds.length === 0) {
        console.error('未找到被标记的元素');
        window.close();
        return;
      }
      
      const elementBounds = response.bounds as BoundingBox[];
      console.log(`找到 ${elementBounds.length} 个被标记的元素`);
      
      // 截图
      try {
        // 获取当前窗口ID用于截图
        const currentWindow = await chrome.windows.getCurrent();
        const windowId = currentWindow.id;
        
        if (windowId === undefined) {
          throw new Error('无法获取窗口ID');
        }
        
        const dataUrl = await chrome.tabs.captureVisibleTab(windowId, {
          format: 'png',
          quality: 100
        });
        
        // 处理图像：使用DOM获取的位置信息切割图像
        console.log('开始处理图像...');
        // 截图API返回的图片尺寸可能与视口尺寸不同（考虑设备像素比）
        // 需要根据实际截图尺寸调整坐标
        const img = new Image();
        img.src = dataUrl;
        await new Promise((resolve) => {
          img.onload = () => resolve(null);
          img.onerror = () => resolve(null);
        });
        
        const screenshotWidth = img.width;
        const screenshotHeight = img.height;
        const viewportWidth = tab.width || window.innerWidth;
        const viewportHeight = tab.height || window.innerHeight;
        
        // 计算缩放比例
        const scaleX = screenshotWidth / viewportWidth;
        const scaleY = screenshotHeight / viewportHeight;
        
        // 调整坐标以匹配截图尺寸
        const adjustedBoxes = elementBounds.map(box => ({
          ...box,
          x: Math.round(box.x * scaleX),
          y: Math.round(box.y * scaleY),
          width: Math.round(box.width * scaleX),
          height: Math.round(box.height * scaleY),
          number: box.number
        }));
        
        const { boxes, croppedImages } = await processScreenshot(dataUrl, adjustedBoxes);
        console.log(`成功切割 ${boxes.length} 个图像`);
        
        // 下载原始截图
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
        await chrome.downloads.download({
          url: dataUrl,
          filename: `screenshot-${timestamp}.png`,
          saveAs: false
        });
        
        // 下载每个切割后的图像
        for (let i = 0; i < croppedImages.length; i++) {
          const box = boxes[i];
          await chrome.downloads.download({
            url: croppedImages[i],
            filename: `cropped-${timestamp}-${box.number}.png`,
            saveAs: false
          });
        }
        
        console.log('所有图像已保存');
      } catch (screenshotError) {
        console.error('截图或处理失败:', screenshotError);
        // 即使截图失败，也继续关闭popup
      }
      
      // 关闭popup
      window.close();
    } catch (error) {
      console.error('错误:', error);
    }
  });
});

