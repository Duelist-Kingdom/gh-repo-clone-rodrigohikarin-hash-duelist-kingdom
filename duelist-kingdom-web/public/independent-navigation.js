const views = [...document.querySelectorAll('#accountSidebar [data-view]')];
function updateView() {
  for (const button of views) {
    if (button.classList.contains('active')) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
}
// A arena também muda de seção por seus atalhos internos.
const observer = new MutationObserver(updateView);
for (const button of views) observer.observe(button, {attributes:true, attributeFilter:['class']});
updateView();
