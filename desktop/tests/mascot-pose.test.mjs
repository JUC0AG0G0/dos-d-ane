import test from 'node:test';
import assert from 'node:assert/strict';
import {mascotPose} from '../src/mascot-pose.js';
test('mascot bends with measured forward posture and clears when tracking ends',()=>{
  const frame={state:'bad',metrics:{headPitch:38,neckForward:null},regions:{head:'bad',neck:'unknown'},coverage:'partial'};
  assert.equal(mascotPose(frame).pitch,38);
  assert.equal(mascotPose(frame).forward,0);
  assert.equal(mascotPose(frame,false).tracked,false);
  assert.equal(mascotPose({...frame,state:'unknown'}).bend,0);
});
test('sideways tilt and uneven shoulders do not fabricate a curved back',()=>{
  const frame={state:'bad',metrics:{headPitch:0,headTilt:30,neckLateral:25,shoulderTilt:15},regions:{shoulders:'bad'},coverage:'partial'};
  assert.equal(mascotPose(frame).bend,0);
  assert.equal(mascotPose(frame).roll,-30);
  assert.equal(mascotPose(frame).lateral,-25);
  assert.equal(mascotPose({...frame,metrics:{headPitch:NaN,neckForward:Infinity}}).bend,0);
});
test('head rotation and forward translation remain independent, including looking up',()=>{
  const pose=metrics=>mascotPose({state:'good',metrics});
  assert.equal(pose({headPitch:-25}).pitch,-25);
  assert.equal(pose({headPitch:-25}).forward,0);
  assert.equal(pose({neckForward:.225,neckSource:'world'}).forward,50);
  assert.equal(pose({neckForward:.225,neckSource:'world'}).pitch,0);
  assert.equal(pose({neckForward:.375,neckSource:'profile'}).forward,50);
  assert.equal(pose({headPitch:5}).pitch,5,'small movements are not hidden by a posture threshold');
});
test('face matrix and image-landmark roll use their respective coordinate conventions',()=>{
  const matrixPose=mascotPose({state:'good',metrics:{headTilt:20,headYaw:30},face:{}});
  const landmarkPose=mascotPose({state:'good',metrics:{headTilt:-20}});
  assert.equal(matrixPose.roll,landmarkPose.roll);
  assert.equal(matrixPose.yaw,-30);
  const missing=mascotPose({state:'unknown',metrics:{headPitch:30,neckForward:.4,headTilt:25}});
  for(const key of ['pitch','forward','roll','yaw','lateral'])assert.equal(Math.abs(missing[key]),0);
});
test('live motion does not wait for posture-category hysteresis',()=>{
  const result=mascotPose({state:'unknown',rawState:'good',settling:true,metrics:{headPitch:12}});
  assert.equal(result.tracked,true);
  assert.equal(result.pitch,12);
});
test('a measured torso tilts the donkey, mirrored like the preview, with shoulders relative to it',()=>{
  const frame={state:'warning',view:'front',metrics:{torsoTilt:12,shoulderTilt:-8},regions:{torso:'warning'}};
  const pose=mascotPose(frame);
  assert.equal(pose.torsoRoll,-12);
  assert.equal(pose.shoulders,4,'the torso already carries -12°, the shoulders add the rest');
  assert.equal(mascotPose({state:'good',metrics:{torsoTilt:12}}).shoulders,0,'unmeasured shoulders stay level');
});
test('in a profile camera view the torso leans forward toward the face',()=>{
  const landmarks=[];
  landmarks[0]={x:.6,y:.3,visibility:1};
  landmarks[7]={x:.5,y:.3,visibility:1};
  const frame={state:'bad',view:'profile',landmarks,metrics:{torsoTilt:20},regions:{torso:'bad'}};
  assert.equal(mascotPose(frame).torsoLean,20);
  assert.equal(mascotPose(frame).torsoRoll,0,'profile tilt is not a sideways lean');
  landmarks[0]={x:.4,y:.3,visibility:1};
  assert.equal(mascotPose(frame).torsoLean,-20,'same image tilt, facing the other way, is a lean back');
});
test('without visible hips the upper back follows the forward head',()=>{
  const pose=mascotPose({state:'bad',metrics:{neckForward:.45,neckSource:'world'},regions:{neck:'bad'}});
  assert.equal(pose.torsoLean,20);
  assert.equal(mascotPose({state:'good',metrics:{}}).torsoLean,0);
});
test('faulty regions are painted orange or red, never while tracking is lost',()=>{
  const frame={state:'bad',metrics:{},regions:{head:'bad',neck:'warning',shoulders:'good',torso:'unknown'}};
  const pose=mascotPose(frame);
  assert.deepEqual(
    [pose.headState,pose.neckState,pose.shouldersState,pose.torsoState],
    [100,50,0,0],
  );
  assert.equal(mascotPose(frame,false).headState,0);
  assert.equal(mascotPose({...frame,state:'unknown'}).headState,0);
});
