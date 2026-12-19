import browser from "webextension-polyfill"

export async function resetStorageWithDebugDatas(datasetName: string) {
    console.log("0 - Write storage with initial data if needed")

    const localData = (await fetch(browser.runtime.getURL("/" + datasetName + "-storage-local.json"))
            .then((res)=> res.json())
            .catch((e) => {
                console.info("no " + datasetName + "-storage-local.json", e)
            })
    )
    const syncData = (await fetch(browser.runtime.getURL("/" + datasetName + "-storage-sync.json"))
            .then((res)=> res.json())
            .catch((e) => {
                console.info("no " + datasetName + "-storage-sync.json", e)
            })
    )

    if(localData) {
        await browser.storage.local.clear()
        await browser.storage.local.set(localData)
        console.info("wrote local storage data")
    }

    if(syncData) {
        await browser.storage.sync.clear()
        await browser.storage.sync.set(syncData)
        console.info("wrote sync storage data")
    }
}

export const storageWrittenPromise = resetStorageWithDebugDatas("empty")