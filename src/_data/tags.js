// 从作品清单里自动汇总所有标签，首页的筛选按钮按这个顺序显示。
import projects from './projects.js';

export default Array.from(new Set(projects.flatMap((project) => project.tags)));
