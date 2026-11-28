import test from 'node:test';
import assert from 'node:assert/strict';
import nodemailer from 'nodemailer';
import { sendVerificationEmail } from './verificationMail.js';

test('[AC-37] Gmail mail adapter uses TLS, bounded timeouts and no logging; tests never contact SMTP', async t => {
  const email='student@tu-sofia.bg'; let options, message, closed=0, mode='success';
  t.mock.method(nodemailer,'createTransport',config=>{
    options=config;
    return {sendMail:async input=>{message=input;if(mode==='throw')throw new Error('SMTP failed');return mode==='empty'?{}:{accepted:mode==='reject'?[]:[email]};},close:()=>{closed++;}};
  });
  try{
    for(const [user,pass] of [['',''],['invalid@example.com','abcdefghijklmnop'],['sender@gmail.com','bad']]){
      process.env.SMTP_USER=user;process.env.SMTP_APP_PASSWORD=pass;
      await assert.rejects(sendVerificationEmail(email,'12345678'),/not configured/);
    }
    process.env.SMTP_USER='sender@gmail.com';process.env.SMTP_APP_PASSWORD='abcd efgh ijkl mnop';
    await sendVerificationEmail(email,'12345678');
    assert.equal(options.secure,true);assert.equal(options.port,465);assert.equal(options.host,'smtp.gmail.com');
    assert.equal(options.auth.pass,'abcdefghijklmnop');assert.equal(options.debug,false);assert.equal(options.logger,false);
    assert.ok(options.connectionTimeout<=5000 && options.socketTimeout<=10000);
    assert.equal(message.to,email);assert.equal(message.from.address,'sender@gmail.com');assert.match(message.text,/12345678/);
    assert.equal(message.html,undefined);assert.equal(closed,1);
    for(const value of ['reject','empty','throw']){mode=value;await assert.rejects(sendVerificationEmail(email,'12345678'));}
    assert.equal(closed,4);
  }finally{process.env.SMTP_USER='';process.env.SMTP_APP_PASSWORD='';}
});
