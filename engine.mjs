export const cases = [
  {title:'行動不便長者',level:4,needs:['行動協助','居家安全'],home:'居家有障礙',care:'家屬可部分協助',budget:'中'},
  {title:'失智且照顧者年長',level:5,needs:['日常照顧','記憶與生活支持','喘息'],home:'與家人同住',care:'照顧者年長',budget:'高'},
  {title:'獨居且預算有限',level:3,needs:['餐飲','交通','社區支持'],home:'獨居',care:'缺乏固定照顧者',budget:'低'}
]

export function recommend(profile, rules) {
  return rules.filter(r=>r.enabled && profile.needs.includes(r.need)).map(r=>{
    const reasons=[r.reason]
    let score=r.weight
    function boost(condition,text) {
      if(condition) {score+=25; reasons.push(text)}
    }
    boost(profile.home==='居家有障礙' && r.need==='居家安全','住家有障礙')
    boost(profile.home==='獨居' && r.need==='社區支持','獨居需要定期聯繫')
    boost(profile.care==='照顧者年長' && r.need==='喘息','照顧者年長')
    boost(profile.care==='缺乏固定照顧者' && r.need==='餐飲','缺乏固定照顧者')
    boost(profile.level>=5 && r.need==='日常照顧','示範需要等級較高')
    const cheaper=profile.budget==='低' && r.other && r.price && r.other[1]<r.price[0]
    if(cheaper) reasons.push('預算低，優先列出較低價選項')
    const options=[[r.primary,r.price],[r.alternative,r.other]]
    if(cheaper) options.reverse()
    return {need:r.need,score,reasons,unit:r.unit,options}
  }).sort((a,b)=>b.score-a.score)
}

export function cost(unit,range) {
  if(!unit) return '給付內服務示意'
  return range ? '自費約 NT$ '+range.join('–')+'／'+unit : '自費待確認'
}
