import { chromeWebStoreReviewUrl } from '../../lib/review/chrome-web-store';

const reviewLink = document.querySelector<HTMLAnchorElement>('#review-link');
if (reviewLink) {
  reviewLink.href = chromeWebStoreReviewUrl(browser.runtime.id);
}
