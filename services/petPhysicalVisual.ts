import type {PetEngineState} from './petStateEngine';
import type {FacialKind} from './softPetFace';
export type CareCondition='famished'|'hungry'|'unsettled'|'drowsy'|'peckish'|'settled';
export interface CareLook {condition:CareCondition;face:FacialKind}
export type PhysicalPet=Pick<PetEngineState,'fullness'|'digestionHealth'|'mood'>;
/** Read-only visual projection. Never writes learning facts, rewards or pet state. */
export function physicalPetLook(state:PhysicalPet):CareLook {
 if(state.fullness<=12)return {condition:'famished',face:'gentle_uneasy'};
 if(state.fullness<=35)return {condition:'hungry',face:'expectant'};
 if((state.digestionHealth??100)<=72)return {condition:'unsettled',face:'gentle_uneasy'};
 if(state.mood==='sleepy'||state.mood==='low_energy')return {condition:'drowsy',face:'sleepy'};
 if(state.fullness<=60)return {condition:'peckish',face:'calm'};
 return {condition:'settled',face:state.mood==='excited'||state.mood==='playful'?'happy':state.fullness>=80||state.mood==='happy'?'satisfied':'calm'};
}
