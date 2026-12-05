"""Fit centered, regularized 5v5 contributions; preserve paired matches in validation."""
import argparse, json
from pathlib import Path
import numpy as np
from scipy.optimize import minimize
from scipy.special import expit
p=argparse.ArgumentParser();p.add_argument('inputs',nargs='+');p.add_argument('--out',required=True);p.add_argument('--baseline',help='JSON containing the previously deployed strength table');args=p.parse_args()
parts=[json.loads(Path(f).read_text()) for f in args.inputs];games=sorted(sum([p['games'] for p in parts],[]),key=lambda g:g['index']);ids=parts[0]['roster'];lookup={sid:i for i,sid in enumerate(ids)}
assert len(set(g['index'] for g in games))==len(games)
X=np.zeros((len(games),len(ids)+1));X[:,0]=1;y=np.array([g['result'] for g in games]);pairs=np.array([g['pair'] for g in games])
for i,g in enumerate(games):
 for sid in g['a']:X[i,lookup[sid]+1]=1
 for sid in g['b']:X[i,lookup[sid]+1]=-1
ridge=np.array([.01]+[4.0]*len(ids))
def fit(A,b):
 def fun(w):
  z=A@w;pr=expit(z);return np.sum(np.logaddexp(0,z)-b*z)+.5*np.sum(ridge*w*w),A.T@(pr-b)+ridge*w
 result=minimize(fun,np.zeros(A.shape[1]),jac=True,method='L-BFGS-B',options={'maxiter':1000,'gtol':1e-9,'ftol':1e-12});assert result.success,result.message
 return result.x
w=fit(X,y);prob=expit(X@w);H=X.T@((prob*(1-prob))[:,None]*X)+np.diag(ridge);bread=np.linalg.pinv(H);meat=np.zeros_like(H)
for pair in np.unique(pairs):
 mask=pairs==pair;score=X[mask].T@(y[mask]-prob[mask]);meat+=np.outer(score,score)
se=np.sqrt(np.maximum(0,np.diag(bread@meat@bread)))
old={'dragon':.351,'leaf':.157,'gorgon':-.195,'squid':-.044,'wind':.023,'pluto':.221,'pede':-.245,'tagore':-.208,'hauris':-.166,'faraday':-.043,'moon':.023,'frost':-.02,'wild':.02,'hephaestus':.046,'leigong':-.289,'inkarm':-.001,'barren':.217,'mush':.016,'kaleo':.079,'siren':.003,'bone':-.159,'aegis':-.167,'shroom':-.002,'phantom':.382}
if args.baseline:
 old=json.loads(Path(args.baseline).read_text())['strength']
cv=np.zeros_like(y)
for fold in range(5):
 train=pairs%5!=fold;cw=fit(X[train],y[train]);cv[~train]=expit(X[~train]@cw)
def metrics(pr):
 pr=np.clip(pr,1e-8,1-1e-8);return{'brier':round(float(np.mean((pr-y)**2)),5),'logLoss':round(float(-np.mean(y*np.log(pr)+(1-y)*np.log(1-pr))),5)}
rows=[]
for sid in ids:
 j=lookup[sid];present=np.array([sid in g['a'] or sid in g['b'] for g in games]);score=sum(g['result'] if sid in g['a'] else 1-g['result'] for g in games if sid in g['a'] or sid in g['b']);rows.append({'id':sid,'strength':round(float(w[j+1]),3),'approx95':[round(float(w[j+1]-1.96*se[j+1]),3),round(float(w[j+1]+1.96*se[j+1]),3)],'appearances':int(present.sum()),'teamScoreRate':round(score/present.sum(),4),'oldStrength':old.get(sid,0)})
rows.sort(key=lambda r:r['strength'],reverse=True)
report={'method':'Ridge logistic P(left win)=sigmoid(intercept+sum(left strengths)-sum(right strengths)); draws=0.5. Paired side swaps stay in one 5-fold CV group. Uncertainty: approximate paired-cluster robust 95% intervals around regularized estimates.','games':len(games),'pairs':len(set(pairs)),'level':100,'roster':len(ids),'seed':parts[0]['seed'],'ridge':4.0,'intercept':round(float(w[0]),4),'strength':{sid:round(float(w[j+1]),3) for j,sid in enumerate(ids)},'ranking':rows,'oldModel':metrics(expit(X@np.array([0]+[old.get(sid,0) for sid in ids]))),'pairedCrossValidation':metrics(cv),'training':metrics(prob),'outcomes':{r:sum(g['result']==v for g in games) for r,v in [('leftWin',1),('rightWin',0),('draw',.5)]},'averageTurns':round(sum(g['turns'] for g in games)/len(games),2),'timeouts':sum(g['timeout'] for g in games),'parryUses':sum(g['parries'] for g in games),'parrySuccess':sum(g['parryWins'] for g in games),'switches':sum(g['switches'] for g in games),'inputs':args.inputs,'baseline':args.baseline}
Path(args.out).write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print(json.dumps({k:report[k] for k in ['games','outcomes','averageTurns','timeouts','oldModel','pairedCrossValidation','intercept','parryUses','parrySuccess']},ensure_ascii=False));print(json.dumps(rows,ensure_ascii=False))
