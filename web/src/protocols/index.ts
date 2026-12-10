/**
 * 協定專屬畫面的登記表。協定只能提供「面板裡的內容」,不能改版面。
 * 新協定在 web/src/protocols/<id>/ 實作後,在這裡加一行。
 */
import type { ReactNode } from "react";
import type { RunView } from "../lib/runView";
import type { QResource } from "../ui";
import { caseChart } from "./case_chart";
import { clusterDualChain } from "./cluster_dual_chain";

export interface ProtocolView {
  /** Alice 畫面上方切換協定時顯示的短名稱 */
  name: string;
  /** true:鍊式協定(有 control bit、論文表 1–3 的規則抽屜) */
  chained: boolean;
  /** false:這個協定不另外抽樣 KEY 回合(後端協定類別的 key_sampling),畫面不顯示 KEY 抽樣錯誤率。沒寫就是有抽樣 */
  keySampling?: boolean;
  /** Alice 面板最上面:公開的資源定義(教學用,不讀執行中的態) */
  resourceCard?: () => ReactNode;
  /** 公開的資源定義:通道面板用它推算「這一輪量子態怎麼變」(教學計算,不讀執行中的態) */
  resource?: QResource;
  /** 通道面板下方:協定公布的資訊(只讀 extra) */
  announcements?: (view: RunView) => ReactNode;
}

export const PROTOCOL_VIEWS: Record<string, ProtocolView> = {
  cluster_dual_chain: clusterDualChain,
  case_chart: { ...caseChart, keySampling: false },
};
