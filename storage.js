"use strict";
const fs=require("node:fs"),path=require("node:path"),config=require("./config");
const file=path.resolve(config.dataFile); let state;
function defaults(){return {version:2,global:{ownerPanel:{roomPriceCents:100,vipRoleId:"",vipGuildId:""},users:{},purchases:{},webhookDeliveries:{},sales:[]},guilds:{}};}
function load(){if(!state){try{state=JSON.parse(fs.readFileSync(file,"utf8"));}catch{state=defaults();}state.global||=defaults().global;state.guilds||={};state.global.users||={};state.global.purchases||={};state.global.webhookDeliveries||={};state.global.sales||=[];}return state;}
function save(){fs.mkdirSync(path.dirname(file),{recursive:true});const tmp=file+".tmp";fs.writeFileSync(tmp,JSON.stringify(load(),null,2));fs.renameSync(tmp,file);}
function guild(id){const s=load();return s.guilds[id]|| (s.guilds[id]={managers:[],roomChannelId:"",salesLogChannelId:"",roomLogChannelId:"",systemLogChannelId:"",prices:{roomCents:100}});}
function user(id){const s=load();return s.global.users[id]||(s.global.users[id]={credits:0,purchased:0,used:0});}
function update(fn){const result=fn(load());save();return result;}
module.exports={load,save,guild,user,update};
