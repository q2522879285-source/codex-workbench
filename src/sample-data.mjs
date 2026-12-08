
export function sampleWorkspace(){
  const updatedAt='2026-06-14T10:00:00+08:00';
  const item=(id,title,status,statusLabel,summary)=>({id,title,status,statusLabel,summary,nextAction:summary,latestProgress:summary,updatedAt,sources:[]});
  const items=[
    item('work-01','暮色放映 · 确认开场图','action','今天优先','从两个设计方向里定下开场主图。'),
    item('work-02','确认放映片单','reply','待回复','核对两支短片的放映授权和播放顺序。'),
    item('work-03','交付投影版海报','action','可以行动','准备两版尺寸，核对字距与留白。'),
    item('work-04','场地技术确认','waiting','等待','确认现场音响和投影输入。'),
    item('work-05','复核观众指引','verify','核查','校对签到时间和入口。'),
    item('work-06','发布志愿者手册','action','可以行动','确认分工，发出内部预演安排。'),
    item('work-07','活动视觉第一轮','done','已完成','两种海报方向已准备，可并排对比。'),
    item('work-08','放映主题定稿','done','已完成','本次独立放映以「余光」为主题。')
  ];
  const dailyProjects=[
    ['daily-film','短片练习 · 雨停之后','调整短片的镜头顺序','开场改成雨后的街灯。'],
    ['daily-site','个人网站 · 折叠展厅','完善作品墙','试一下大图和留白的比例。'],
    ['daily-photo','日常摄影 · 城市拾光','筛选夜景照片','整理一组暖色系街景。']
  ].map(([id,title,task,summary],i)=>{const slot={id:id+'-01',title:task,summary,status:'active'};return {id,title,summary,tasks:[slot],latest:{...slot,at:'2026-06-1'+(4-i)+'T09:00:00+08:00'}};});
  return {items,recentProgress:items.slice(-2),backgroundItems:[],dailyProjects,updatedAt,dailyRevision:'sample',dataFingerprint:'sample'};
}

