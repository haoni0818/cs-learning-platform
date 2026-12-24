import {initializeApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {onSchedule} from 'firebase-functions/v2/scheduler';
import {collect} from './collect.js';

initializeApp();
export const collectHomework=onSchedule({
  schedule:'0,2,10,30 0 * * *',timeZone:'Asia/Shanghai',retryCount:3,
  maxInstances:1,timeoutSeconds:480
},async()=>{await collect(getFirestore());});
