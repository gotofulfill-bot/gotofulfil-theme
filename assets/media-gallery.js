import { Component } from '@theme/component';
import { ThemeEvents, ZoomMediaSelectedEvent } from '@theme/events';
import { StandardEvents, ProductSelectEvent } from '@shopify/events';

/**
 * A custom element that renders a media gallery.
 *
 * @typedef {object} Refs
 * @property {import('./zoom-dialog').ZoomDialog} [zoomDialogComponent] - The zoom dialog component.
 * @property {import('./slideshow').Slideshow} [slideshow] - The slideshow component.
 * @property {HTMLElement[]} [media] - The media elements.
 *
 * @extends Component<Refs>
 */
export class MediaGallery extends Component {
  connectedCallback() {
    super.connectedCallback();

    const { signal } = this.#controller;
    const target = this.closest('.shopify-section, dialog');

    target?.addEventListener(StandardEvents.productSelect, this.#handleProductSelect, { signal });
    this.refs.zoomDialogComponent?.addEventListener(ThemeEvents.zoomMediaSelected, this.#handleZoomMediaSelected, {
      signal,
    });
  }

  #controller = new AbortController();

  disconnectedCallback() {
    super.disconnectedCallback();

    this.#controller.abort();
  }

  /**
   * Handles a product select event by replacing the current media gallery with a new one.
   *
   * @param {ProductSelectEvent} event - The product select event.
   */
  #handleProductSelect = (event) => {
    if (!(event.target instanceof Element) || event.target.closest('product-card')) return;

    // 先本地切到所选属性对应的图片，不等服务器返回
    const section = this.closest('.shopify-section, dialog');
    const selectedOption = section?.querySelector('input[data-option-media-id]:checked');
    const selectedMediaId = selectedOption?.getAttribute('data-option-media-id');

    if (selectedMediaId) {
      const slideshow = this.slideshow;
      const thumbnails = slideshow?.refs?.thumbnails;
      const thumbnailsContainer = slideshow?.refs?.thumbnailsContainer;
      const prevIndex = slideshow?.current ?? 0;

      // select() 内部会调用 #centerSelectedThumbnail()：把缩略图轨道滚到目标缩略图，
      // 并更新 aria-selected。而服务端返回的新画廊会把变体图重排到第 1 位，
      // 两者叠加就表现为「缩略图跳到后面又跳回来」。
      // 这里先记下轨道滚动位置，调用后立刻还原，让第 1 个缩略图留在原地不动 ——
      // 变体图会随服务端返回的 HTML 直接渲染到第 1 位，视觉上没有跳动。
      const prevScrollTop = thumbnailsContainer?.scrollTop ?? 0;
      const prevScrollLeft = thumbnailsContainer?.scrollLeft ?? 0;

      slideshow?.select({ id: selectedMediaId }, undefined, { animate: false });

      if (thumbnailsContainer) {
        thumbnailsContainer.scrollTop = prevScrollTop;
        thumbnailsContainer.scrollLeft = prevScrollLeft;
      }

      // 选中态与计数器一并还原，避免高亮短暂跳到别的缩略图上
      if (thumbnails?.length) {
        for (let i = 0; i < thumbnails.length; i++) {
          thumbnails[i].setAttribute('aria-selected', i === prevIndex ? 'true' : 'false');
        }
      }
      if (slideshow?.refs?.current) {
        slideshow.refs.current.textContent = String(prevIndex + 1);
      }
    }

    event.promise
      .then(({ detail }) => {
        if (!detail?.html) return;

        const { html } = detail;
        const newMediaGallery = html.querySelector('media-gallery');
        if (!newMediaGallery) return;

        this.replaceWith(newMediaGallery);
      })
      .catch((error) => {
        if (error?.name !== 'AbortError') console.warn('[media-gallery] Event promise rejected:', error);
      });
  };

  /**
   * Handles the 'zoom-media:selected' event.
   * @param {ZoomMediaSelectedEvent} event - The zoom-media:selected event.
   */
  #handleZoomMediaSelected = async (event) => {
    this.slideshow?.select(event.detail.index, undefined, { animate: false });
  };

  /**
   * Zooms the media gallery.
   *
   * @param {number} index - The index of the media to zoom.
   * @param {PointerEvent} event - The pointer event.
   */
  zoom(index, event) {
    this.refs.zoomDialogComponent?.open(index, event);
  }

  /**
   * Preloads an image.
   * @param {number} index - The index of the media to preload.
   */
  preloadImage(index) {
    const zoomDialogMedia = this.refs.zoomDialogComponent?.refs.media[index];
    if (!zoomDialogMedia) return;

    this.refs.zoomDialogComponent?.loadHighResolutionImage(zoomDialogMedia);
  }

  get slideshow() {
    return this.refs.slideshow;
  }

  get media() {
    return this.refs.media;
  }

  get presentation() {
    return this.dataset.presentation;
  }
}

if (!customElements.get('media-gallery')) {
  customElements.define('media-gallery', MediaGallery);
}
