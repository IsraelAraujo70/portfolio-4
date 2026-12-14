import { expect, test } from "@playwright/test";

test("sailing across the lake is also possible without taking the tour",async({page})=>{
  await page.goto('/')
  const boat=page.getByRole('button',{name:/Meet Pingo/})
  const scene=page.locator('#surface')
  await expect(boat).toBeVisible()
  const area=await scene.boundingBox()
  if(!area)throw Error("Missing lake")
  const target={x:area.width*.22,y:area.height*.8}
  await page.mouse.click(target.x,target.y)
  await expect.poll(async()=>{
    const rect=await boat.boundingBox()
    return rect?Math.abs(rect.x+rect.width/2-target.x):Infinity
  }).toBeLessThan(2)
  await expect(page.getByRole("heading",{level:1})).toBeVisible()
})

test("lake tour, handoff to the case, and return to the same stop",async({page})=>{
  await page.goto('/')
  await page.getByRole("button",{name:"Take a tour"}).click()
  await expect(page.getByRole("heading",{name:/Two refunds/})).toBeVisible()
  await page.getByRole('button',{name:/Next →/}).click()
  await page.getByRole('button',{name:/Follow a voice/}).click()
  const modal=page.getByRole('dialog',{name:'Hail'})
  await expect(modal).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole("heading",{name:/Both hands/})).toBeVisible()
  await page.getByRole('button',{name:/Visit InsiderXL/}).click()
  await expect(page.getByRole("heading",{name:/under a second/})).toBeVisible()
  await page.getByRole('button',{name:/Previous stop/}).click()
  await expect(page.getByRole('heading',{name:/Two windows/})).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole("button",{name:"Take a tour"})).toBeFocused()
})

test("Pingo routes a Portuguese command and an English lighting request",async({page})=>{
  await page.goto('/')
  await page.getByRole('button',{name:/Meet Pingo/}).click()
  const prompt=page.getByRole('combobox')
  await prompt.fill('me mostra um bug')
  await prompt.press('Enter')
  await expect(page.getByRole('dialog',{name:'Anabasis'})).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+k')
  await prompt.fill("make it night")
  await prompt.press("Enter")
  await expect(page.getByRole("slider")).toHaveValue('0')
  await expect(page.getByRole('dialog')).not.toBeVisible()
})

test("commands are bounded and can be cancelled",async({page})=>{
  await page.goto('/')
  await page.getByRole('button',{name:'Open command menu'}).click()
  const prompt=page.getByRole("combobox")
  await prompt.fill("xyzunsupported")
  await prompt.press("Enter")
  await expect(page.getByText(/couldn’t find/)).toBeVisible()
  await prompt.fill("")
  await prompt.press("ArrowDown")
  await expect(page.getByRole('option',{selected:true})).toContainText("double refund")
  await prompt.press("Escape")
  await expect(page.getByRole('button',{name:'Open command menu'})).toBeFocused()
})

test("audio starts only on request and toggles off",async({page})=>{
  await page.goto('/')
  const sound=page.getByRole('button',{name:/Lake sounds/})
  await expect(sound).toHaveAttribute("aria-pressed","false")
  await sound.click()
  await expect(sound).toHaveAttribute("aria-pressed","true")
  await sound.click()
  await expect(sound).toHaveAttribute("aria-pressed","false")
})
