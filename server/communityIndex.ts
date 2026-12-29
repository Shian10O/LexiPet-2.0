import {createCommunityDemo} from "./communityDemo";
const port=Number(process.env.LEXIPET_COMMUNITY_PORT || 4240);
if(!Number.isSafeInteger(port)||port<1024||port>65535)throw Error("Invalid community port");
const server=await createCommunityDemo();
server.listen(port,"127.0.0.1",()=>console.log("LexiPet Community: http://127.0.0.1:"+port));
