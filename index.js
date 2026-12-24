"use strict";
const {Client,GatewayIntentBits,Partials,REST,Routes,MessageFlags,ActivityType}=require("discord.js");
const config=require("./config"),commands=require("./commands"),interactions=require("./interactions"),systems=require("./systems"),storage=require("./storage"),panels=require("./panels"),utils=require("./utils");
const TOKEN=process.env.DISCORD_TOKEN,CLIENT_ID=process.env.DISCORD_CLIENT_ID;
if(!TOKEN)throw new Error("Configure DISCORD_TOKEN nas variáveis da hospedagem.");
if(!CLIENT_ID)throw new Error("Configure DISCORD_CLIENT_ID nas variáveis da hospedagem.");
const client=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMembers,GatewayIntentBits.GuildMessages,GatewayIntentBits.MessageContent],partials:[Partials.Channel,Partials.Message,Partials.GuildMember]});
async function registerCommands(){const rest=new REST({version:"10"}).setToken(TOKEN);await rest.put(Routes.applicationCommands(CLIENT_ID),{body:[commands.data.toJSON()]});console.log("[ZYPhor Salas] Slash commands registrados.");}
async function prefixCommand(message){
 if(message.author.bot||!message.guild||!message.content.startsWith(config.prefix))return;
 const args=message.content.slice(config.prefix.length).trim().split(/\\s+/),cmd=(args.shift()||"").toLowerCase();
 if(cmd==="s"||cmd==="saldo"){const u=storage.getUser(message.author.id);return message.reply("Seu saldo de salas\\nCompradas: "+(u.purchased||0)+"\\nUtilizadas: "+(u.used||0)+"\\nDisponíveis: "+(u.available||0));}
 if(cmd==="criar")return message.reply(panels.createRoomModePanel());
 if(cmd==="painel"&&(args[0]||"").toLowerCase()==="owner"){
  if(!utils.isOwner(message.author.id))return message.reply("Apenas o proprietário configurado pode abrir o Owner Panel.");
  const sent=await message.channel.send(panels.createOwnerPanel());await sent.pin().catch(()=>{});
  await storage.update(d=>{d.global.ownerPanel={guildId:message.guild.id,channelId:sent.channel.id,messageId:sent.id};return d;});return;
 }
}
client.once("ready",async()=>{
 console.log("[ZYPhor Salas] Online como "+client.user.tag);storage.ensureDirectories();await systems.initializeSystems(client);await registerCommands();
 let idx=0;const rotate=()=>{const list=config.status.activities;if(config.status.enabled&&list.length)client.user.setActivity(list[idx++%list.length],{type:ActivityType.Playing});};rotate();setInterval(rotate,config.status.interval);
});
client.on("messageCreate",m=>prefixCommand(m).catch(e=>console.error("[ZYPhor Salas] Prefix command:",e)));
client.on("interactionCreate",async i=>{
 try{if(i.isChatInputCommand()&&i.commandName==="config"){await commands.execute(i);return;}await interactions.handleInteraction(i);}
 catch(e){console.error("[ZYPhor Salas] Interação:",e);const p={content:"Ocorreu um erro ao executar essa ação.",flags:MessageFlags.Ephemeral};if(i.replied||i.deferred)await i.followUp(p).catch(()=>{});else await i.reply(p).catch(()=>{});}
});
client.on("error",e=>console.error("[ZYPhor Salas] Discord:",e));client.login(TOKEN);